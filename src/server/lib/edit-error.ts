/** A rejected transaction edit with a status the API can return and a message written for the UI. */
export class EditError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "EditError"; // errorResponse recognises it by name
  }
}
