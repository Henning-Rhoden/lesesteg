// Raised when an operation exceeds its time limit, so callers can tell a timeout
// apart from other failures without matching on message text.
export class TimeoutError extends Error {
  constructor(message = "Zeitlimit erreicht") {
    super(message);
    this.name = "TimeoutError";
  }
}

// Bound operations without assuming that a Promise automatically cancels its work.
export async function withTimeout<T>(promise: Promise<T>, milliseconds: number, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError());
      onTimeout?.();
    }, milliseconds);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
