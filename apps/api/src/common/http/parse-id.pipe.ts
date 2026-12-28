import { Injectable, type PipeTransform } from '@nestjs/common';
import { ValidationError } from '../errors/app-error.js';

/** Turns a path parameter into a typed ID with one of the domain's parsers, or answers 400. */
@Injectable()
export class ParseIdPipe<Id extends string> implements PipeTransform<string, Id> {
  constructor(private readonly parse: (value: string) => Id | null) {}

  transform(value: string): Id {
    const id = this.parse(value);
    if (id === null) {
      throw new ValidationError('A path parameter is not a UUID');
    }
    return id;
  }
}
