import { Injectable } from '@nestjs/common';

import type { ExtractedEventItem } from '../schemas/lifepages.schema';

function timeCueMinutes(label?: string | null): number | null {
  if (!label) return null;
  const lower = label.toLowerCase();
  const explicit = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (explicit) {
    let h = Number.parseInt(explicit[1], 10);
    const m = explicit[2] ? Number.parseInt(explicit[2], 10) : 0;
    const ampm = explicit[3];
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    return h * 60 + m;
  }
  if (lower.includes('early morning') || lower.includes('dawn')) return 6 * 60;
  if (lower.includes('morning')) return 9 * 60;
  if (lower.includes('noon') || lower.includes('lunch')) return 12 * 60 + 30;
  if (lower.includes('afternoon')) return 15 * 60;
  if (lower.includes('sunset') || lower.includes('evening')) return 18 * 60;
  if (lower.includes('dinner')) return 20 * 60;
  if (lower.includes('night') || lower.includes('late')) return 22 * 60;
  return null;
}

@Injectable()
export class TimelineService {
  buildChronologicalTimeline(
    events: ExtractedEventItem[]
  ): ExtractedEventItem[] {
    const decorated = events.map((ev, idx) => {
      let epoch = Number.MAX_SAFE_INTEGER;
      if (ev.event_date_iso) {
        const parsed = Date.parse(ev.event_date_iso);
        if (!Number.isNaN(parsed)) epoch = parsed;
      }
      const mins = timeCueMinutes(ev.time_label ?? ev.description);
      return { ev, idx, epoch, mins };
    });

    decorated.sort((a, b) => {
      if (a.epoch !== b.epoch) return a.epoch - b.epoch;
      if (a.mins !== null && b.mins !== null && a.mins !== b.mins) {
        return a.mins - b.mins;
      }
      return a.ev.event_order - b.ev.event_order || a.idx - b.idx;
    });

    return decorated.map((item, order) => ({
      ...item.ev,
      event_order: order,
    }));
  }

  deriveChapterLabel(params: {
    startDate?: Date | null;
    endDate?: Date | null;
    location?: string | null;
    title?: string | null;
  }): string | null {
    if (!params.startDate || !params.endDate) return null;
    const days = Math.round(
      (params.endDate.getTime() - params.startDate.getTime()) /
        (1000 * 60 * 60 * 24)
    );
    if (days < 1) return null;
    const place = params.location?.trim() || params.title?.trim() || 'Journey';
    return `${place} (${days + 1}-Day Chapter)`;
  }
}
