import { randomUUID } from "node:crypto";

export interface Note {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface NewNote {
  title: string;
  body?: string;
}

export class NoteStore {
  private notes = new Map<string, Note>();

  list(): Note[] {
    return [...this.notes.values()].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
  }

  get(id: string): Note | undefined {
    return this.notes.get(id);
  }

  create(input: NewNote): Note {
    const note: Note = {
      id: randomUUID(),
      title: input.title,
      body: input.body ?? "",
      createdAt: new Date().toISOString(),
    };
    this.notes.set(note.id, note);
    return note;
  }

  delete(id: string): boolean {
    return this.notes.delete(id);
  }
}
