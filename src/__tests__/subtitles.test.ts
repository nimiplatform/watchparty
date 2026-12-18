import { describe, expect, it } from "vitest";
import {
  findActiveCue,
  formatTimestamp,
  getSpoilerFreeSubtitleWindow,
  parseSubtitles,
  parseSubtitleTimestamp,
  serializeCuesToVtt,
} from "../utils/subtitles";

describe("SRT & WebVTT subtitle parser", () => {
  it("parses standard SRT with BOM, CRLF, multi-line cues, and inline HTML tags", () => {
    const rawSrt = `\uFEFF1\r\n00:00:01,250 --> 00:00:04,500\r\n<i>MARA:</i> You're burning the midnight reel.\r\nSecond line here.\r\n\r\n2\r\n00:01:02,000 --> 00:01:05,750\r\n{\\an8}JULIAN: Frame 412 tells the truth.\r\n`;

    const cues = parseSubtitles(rawSrt);
    expect(cues).toHaveLength(2);
    expect(cues[0].index).toBe(1);
    expect(cues[0].startTime).toBeCloseTo(1.25, 3);
    expect(cues[0].endTime).toBeCloseTo(4.5, 3);
    expect(cues[0].text).toBe(
      "MARA: You're burning the midnight reel.\nSecond line here.",
    );

    expect(cues[1].index).toBe(2);
    expect(cues[1].startTime).toBeCloseTo(62, 3);
    expect(cues[1].endTime).toBeCloseTo(65.75, 3);
    expect(cues[1].text).toBe("JULIAN: Frame 412 tells the truth.");
  });

  it("parses WebVTT files with headers, NOTE comments, MM:SS.mmm timestamps, and cue settings", () => {
    const rawVtt = `WEBVTT - Demo Track

NOTE
This comment block should be skipped.

00:05.500 --> 00:09.250 align:center line:85%
First VTT cue

01:02:03.400 --> 01:02:06.900
Hour-level cue
`;

    const cues = parseSubtitles(rawVtt);
    expect(cues).toHaveLength(2);
    expect(cues[0].startTime).toBeCloseTo(5.5, 3);
    expect(cues[0].endTime).toBeCloseTo(9.25, 3);
    expect(cues[0].text).toBe("First VTT cue");

    expect(cues[1].startTime).toBeCloseTo(3723.4, 3);
    expect(cues[1].text).toBe("Hour-level cue");

    const vttRoundtrip = serializeCuesToVtt(cues);
    expect(vttRoundtrip.startsWith("WEBVTT")).toBe(true);
    expect(parseSubtitles(vttRoundtrip)).toHaveLength(2);
  });

  it("finds active cues and enforces strict spoiler-free timestamp cutoffs", () => {
    const cues = parseSubtitles(`1
00:00:02,000 --> 00:00:06,000
Early setup line.

2
00:00:10,000 --> 00:00:15,000
Current scene dialogue.

3
00:00:35,000 --> 00:00:40,000
MAJOR SPOILER TWIST: The butler spliced the film!
`);

    expect(findActiveCue(cues, 12)?.text).toBe("Current scene dialogue.");
    expect(findActiveCue(cues, 20)).toBeNull();

    const windowAt12 = getSpoilerFreeSubtitleWindow(cues, 12);
    expect(windowAt12.map((c) => c.text)).toEqual([
      "Early setup line.",
      "Current scene dialogue.",
    ]);
    expect(
      windowAt12.some((c) => c.text.includes("MAJOR SPOILER TWIST")),
    ).toBe(false);
  });

  it("formats and parses edge timestamps safely", () => {
    expect(formatTimestamp(0)).toBe("00:00");
    expect(formatTimestamp(75)).toBe("01:15");
    expect(formatTimestamp(3661)).toBe("1:01:01");
    expect(formatTimestamp(-5)).toBe("00:00");
    expect(parseSubtitleTimestamp("not-a-timestamp")).toBeNull();
    expect(parseSubtitleTimestamp("00:99:10,000")).toBeNull();
  });
});
