import type { ReactionNote, ScreeningItem, ScreeningRoom } from "../types/screening";
import { parseSubtitles } from "../utils/subtitles";

export const NOCTURNE_DEMO_SRT = `1
00:00:01,000 --> 00:00:06,500
NARRATOR: Midnight at Station 9. The last express left twenty minutes ago, yet the ticket booth lamp is still warm.

2
00:00:07,200 --> 00:00:13,400
MARA: You're burning the midnight reel again, Julian. Nobody develops 35mm prints at this hour unless they're hiding a splice.

3
00:00:14,100 --> 00:00:20,800
JULIAN: It's not a splice, Mara. Look at frame 412—the umbrella in the background wasn't there during the dress rehearsal.

4
00:00:21,500 --> 00:00:28,000
MARA: A paper alibi in pouring rain. If the studio brass catch wind of this print, they'll lock the vault before sunrise.

5
00:00:28,900 --> 00:00:35,600
JULIAN: Then we screen it once—off the books, just like '98—and let the projection speak before anyone can rewrite the ending.

6
00:00:36,500 --> 00:00:43,200
MARA: Careful, Julian. We're caught between two red lights here: one track leads to the censor board, the other straight into the river.

7
00:00:44,000 --> 00:00:51,400
PROJECTIONIST (V.O.): Reel two threaded. Carbon arc steady. Keep your eyes on the mirror behind the violinist when the train whistles.

8
00:00:52,300 --> 00:00:59,800
JULIAN: Did you hear that cadence? That's not the harbor foghorn—someone dubbed the old Palais theater chime right into the optical track.

9
00:01:00,600 --> 00:01:08,200
MARA: Wait... my grandfather ran the booth at the Palais until the fire. He used to call that chime "the ghost cue" for missing reels.

10
00:01:09,000 --> 00:01:17,000
JULIAN: Then this isn't an accident at all. Somebody left us breadcrumbs in silver halide—and the real director never left the building.

11
00:01:18,000 --> 00:01:26,400
MARA: Pull the curtain halfway and cut the house lights. If the silver still remembers, let's watch the final two frames together.

12
00:01:27,500 --> 00:01:36,000
NARRATOR: Across the empty seats, dust turns to gold in the projector beam, and Station 9 finally opens its doors to the night.
`;

export const KYOTO_DEMO_SRT = `1
00:00:01,500 --> 00:00:08,000
KENJI: Every autumn, my grandmother folded a paper crane from the torn stubs of cinema tickets.

2
00:00:08,800 --> 00:00:16,200
HARUKA: She said a film doesn't really end when the credits roll—it keeps echoing on the walk back across the Kamo River.

3
00:00:17,000 --> 00:00:25,000
KENJI: Look at the lantern reflection on the water. That's what Ozu meant by mono no aware—a gentle ache for things passing in silence.

4
00:00:26,000 --> 00:00:34,000
HARUKA: Even the rainy matinees felt bright inside the Meigaza repertory house. Two wooden benches, a kettle humming by the lobby door.

5
00:00:35,000 --> 00:00:43,500
KENJI: Tonight's double feature starts in five minutes. Keep your notebook open—I still haven't figured out that third-act cut.

6
00:00:44,500 --> 00:00:54,000
HARUKA: Maybe we're not supposed to solve it alone. That's why we keep a screening club—every pair of eyes notices a different shadow.

7
00:00:55,000 --> 00:01:05,000
NARRATOR: Dusk settles over Kyoto's tiled roofs as the projector shutters click into rhythm, illuminating another evening of shared cinema.
`;

export function createDemoScreeningItems(): ScreeningItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: "demo-nocturne-station-9",
      title: "Nocturne at Station 9 (Demo Noir Short)",
      sourceKind: "demo",
      demoTheme: "nocturne",
      duration: 96,
      subtitleLabel: "Built-in English Noir Script (.srt)",
      cues: parseSubtitles(NOCTURNE_DEMO_SRT),
      addedAt: now,
    },
    {
      id: "demo-paper-cranes-kyoto",
      title: "Paper Cranes of Kyoto (Demo Repertory Reel)",
      sourceKind: "demo",
      demoTheme: "kyoto",
      duration: 66,
      subtitleLabel: "Built-in English Repertory Script (.srt)",
      cues: parseSubtitles(KYOTO_DEMO_SRT),
      addedAt: now,
    },
  ];
}

export function createDefaultScreeningRoom(): ScreeningRoom {
  const now = new Date().toISOString();
  const demoItems = createDemoScreeningItems();
  const primary = demoItems[0];

  const starterNotes: ReactionNote[] = [
    {
      id: "starter-note-1",
      timestamp: 8,
      category: "bookmark",
      emoji: "🎬",
      text: 'Opening noir idiom: "burning the midnight reel" — great hook establishing Julian\'s obsession with the 35mm print.',
      videoId: primary.id,
      videoTitle: primary.title,
      sourceCueText: primary.cues[1]?.text,
      createdAt: now,
    },
    {
      id: "starter-note-2",
      timestamp: 30,
      category: "reaction",
      emoji: "💡",
      text: 'Notice how "off the books, just like \'98" hints at an earlier secret screening between Mara and Julian.',
      videoId: primary.id,
      videoTitle: primary.title,
      sourceCueText: primary.cues[4]?.text,
      createdAt: now,
    },
  ];

  return {
    id: "room-midnight-cinema",
    name: "Midnight Film Club",
    description:
      "Personal local screening room for indie shorts, subtitle study, and film club notes.",
    activeItemId: primary.id,
    playlist: demoItems,
    notes: starterNotes,
    lastPlaybackTime: 10,
    createdAt: now,
    updatedAt: now,
  };
}
