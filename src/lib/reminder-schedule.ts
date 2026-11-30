export class ReminderSchedule {
  private focus: string | null = null;
  private nextAt: number | null = null;
  private busy = false;
  private generation = 0;

  setFocus(id: string | null, now: number): boolean {
    if (id === this.focus) return false;
    this.focus = id;
    this.generation++;
    this.nextAt = id ? now + 15_000 : null;
    return true;
  }

  openSlot(now: number, gap: number) {
    // A time announcement must not postpone a pending task reminder.
    if (this.nextAt === null) this.nextAt = now + gap;
  }

  checkIn() {
    this.generation++;
    this.nextAt = null;
  }

  due(now: number): number | null {
    if (this.busy || this.nextAt === null || now < this.nextAt) return null;
    this.busy = true;
    return this.generation;
  }

  settled(ticket: number, now: number, succeeded: boolean, gap: number) {
    this.busy = false;
    if (ticket !== this.generation || this.nextAt === null) return;
    this.nextAt = now + (succeeded ? gap : 15_000);
  }
}
