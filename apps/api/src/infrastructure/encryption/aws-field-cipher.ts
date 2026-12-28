import {
  buildClient,
  CommitmentPolicy,
  KMS,
  KmsKeyringNode,
  RawAesKeyringNode,
  RawAesWrappingSuiteIdentifier,
  type KeyringNode,
  type KmsKeyringNodeInput,
} from '@aws-crypto/client-node';
import { Inject, Injectable } from '@nestjs/common';
import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import { APP_CONFIG, type AppConfig, type EncryptionConfig } from '../../config/app-config.js';
import type { FieldCipher, FieldLocation } from './field-cipher.js';

const KMS_CONNECTION_TIMEOUT_MS = 2_000;
const KMS_REQUEST_TIMEOUT_MS = 3_000;
const KMS_MAX_ATTEMPTS = 2;
const LOCAL_KEY_NAMESPACE = 'spiriteal';
const LOCAL_KEY_NAME = 'local-development';

type KmsClient = Exclude<ReturnType<NonNullable<KmsKeyringNodeInput['clientProvider']>>, false>;

const { encrypt, decrypt } = buildClient(CommitmentPolicy.REQUIRE_ENCRYPT_REQUIRE_DECRYPT);

/**
 * The AWS Encryption SDK with a KMS key in production, or a local key elsewhere. Every value gets
 * its own data key. Data keys are not cached: the SDK's cache is keyed by the encryption context,
 * which here includes the record, so it would never hit (ADR 0025).
 */
@Injectable()
export class AwsFieldCipher implements FieldCipher {
  private readonly keyring: KeyringNode | null;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.keyring = config.encryption === null ? null : createKeyring(config.encryption);
  }

  async encrypt(location: FieldLocation, plaintext: string): Promise<Buffer> {
    const keyring = this.requireKeyring();
    try {
      const { result } = await encrypt(keyring, plaintext, {
        encryptionContext: toEncryptionContext(location),
      });
      return result;
    } catch (error) {
      throw new ServiceUnavailableError('Could not encrypt a field', { cause: error });
    }
  }

  async decrypt(location: FieldLocation, ciphertext: Buffer): Promise<string> {
    const keyring = this.requireKeyring();
    const { plaintext, messageHeader } = await decrypt(keyring, ciphertext).catch(
      (error: unknown) => {
        throw new ServiceUnavailableError('Could not decrypt a field', { cause: error });
      },
    );
    // The SDK proves the context was not altered; that it is the right one is ours to check.
    for (const [name, value] of Object.entries(toEncryptionContext(location))) {
      if (messageHeader.encryptionContext[name] !== value) {
        throw new Error(`Ciphertext does not belong to this ${name}`);
      }
    }
    return plaintext.toString('utf8');
  }

  private requireKeyring(): KeyringNode {
    if (this.keyring === null) {
      throw new ServiceUnavailableError('Field encryption is not configured');
    }
    return this.keyring;
  }
}

function toEncryptionContext(location: FieldLocation): Record<string, string> {
  const { table, column, recordId, ownerId } = location;
  return { table, column, record: recordId, owner: ownerId };
}

function createKeyring(config: EncryptionConfig): KeyringNode {
  if (config.kind === 'kms') {
    const kms = new KMS({
      region: config.region,
      maxAttempts: KMS_MAX_ATTEMPTS,
      requestHandler: {
        connectionTimeout: KMS_CONNECTION_TIMEOUT_MS,
        requestTimeout: KMS_REQUEST_TIMEOUT_MS,
      },
    });
    // The SDK accepts this very client; only its types predate `exactOptionalPropertyTypes`.
    const client = kms as unknown as KmsClient;
    // KmsKeyringNode is a KeyringNode, but through a generated base class the rule cannot follow.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    return new KmsKeyringNode({
      generatorKeyId: config.keyArn,
      // Ciphertext names the key it needs; never follow it to another region.
      clientProvider: (region) => (region === config.region ? client : false),
    });
  }
  // The SDK requires a key in memory of its own, not a view into Node's shared buffer pool.
  const isolatedKey = new Uint8Array(config.key.length);
  isolatedKey.set(config.key);
  return new RawAesKeyringNode({
    keyNamespace: LOCAL_KEY_NAMESPACE,
    keyName: LOCAL_KEY_NAME,
    unencryptedMasterKey: isolatedKey,
    wrappingSuite: RawAesWrappingSuiteIdentifier.AES256_GCM_IV12_TAG16_NO_PADDING,
  });
}
