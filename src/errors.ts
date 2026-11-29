import type { SimuliteResult } from './types';

export class SimuliteError extends Error {
  result?: SimuliteResult;
  constructor(message: string, result?: SimuliteResult) {
    super(message);
    this.name = 'SimuliteError';
    this.result = result;
  }
}
