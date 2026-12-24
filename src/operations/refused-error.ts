/**
 * A change that is refused because of how things stand, such as an Invitation that has expired.
 * The message is for whoever tried, so pages may show it.
 */
export class RefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefusedError";
  }
}
