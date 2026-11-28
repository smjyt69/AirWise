/** Error that is safe to show to the client. Anything else becomes a generic 500. */
export class HttpError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} code short machine-readable code
   * @param {string} message safe, human-readable message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}
