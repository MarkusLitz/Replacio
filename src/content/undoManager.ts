export interface UndoSnapshot {
  element: HTMLElement;
  insertedText: string;
  cursorRelativeOffset: number;
  originalSegment: string;
}

export class UndoManager {
  private lastReplacement: UndoSnapshot | null = null;

  public record(snapshot: UndoSnapshot): void {
    this.lastReplacement = snapshot;
  }

  public peek(): UndoSnapshot | null {
    return this.lastReplacement;
  }

  public consume(): UndoSnapshot | null {
    const current = this.lastReplacement;
    this.lastReplacement = null;
    return current;
  }

  public clear(): void {
    this.lastReplacement = null;
  }
}
