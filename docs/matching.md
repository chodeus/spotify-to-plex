---
title: Track Matching
nav_order: 5
---

# Track Matching

This app tries to match songs as best as possible using different approaches. When a song can't be matched even though you have it, it's best to raise an issue so we can dive into it.

---

## How Matching Works

The app uses multiple search strategies to find your songs in Plex:

- Artist and track name matching
- Album cross-referencing
- Fuzzy matching for variations (remixes, live versions)
- Multiple search approaches with customizable settings

When a song is found but isn't a perfect match, you will see a warning indicator.

---

## Standard or Strict

The app has two ready-made lists of match filters. A new install starts with **Standard**.

| | Standard | Strict |
|---|---|---|
| **Good for** | Nothing downloads your missing songs | Lidarr or SLSKD downloads your missing songs, with its automatic sync on |
| **Compares** | Artist, title and album | Artist, title and album, and also length and version |
| **Your playlists** | Fuller, but sometimes a remix or a live version takes the place of the song | The right version or none: shorter at first, fuller as downloads arrive |

To switch, go to **Settings → Matching** and click **Use Strict** or **Use Standard**. Only the match filters change; text processing and search approaches stay as they are. If you have your own match filters, **Export** them first.

The next sync uses the new filters. Matches you made by hand stay. Any other matched song is searched again once its match is a week old, or when you click **Search again** on its playlist's page.

{: .warning }
Going back to v1.0.107 or earlier? Click **Use Standard** first. Those versions cannot read the Strict filters, and your playlists would come out empty.

### What Strict checks

![The strict match filters](assets/images/strict_filters.jpg)

**Length, on every rule.** An exact copy scores 99% or more, and a radio edit against the album version about 80 to 90%. An extended mix is usually below 65%, and is refused. Some ListenBrainz and Apple Music songs come without a length. The rules that ask for the exact title then skip this check, and the others find nothing.

**Version, on every rule.** Two remixes can be equally long, so this compares what the titles say. Featured artists, the words in your Text processing list, and the year in `(2013 Remaster)` do not count as a difference. `(Jauz remix)`, `- UK Edit` and a year by itself do.

**The order.** The first rule that finds something decides, so the exact-title rules come first. A later rule wins only when it finds the exact edit you asked for: same artist, title and version, and a length within 3%.

A wrong match is easy to miss, while a missing song can be downloaded and is matched once its file arrives. That is why Strict prefers the miss. It downloads nothing by itself: turn on the automatic sync of [Lidarr](integrations/lidarr) or [SLSKD](integrations/slskd) for that.

### Fine-tune

The defaults fit most libraries. When songs are missing, open the playlist, click **View missing songs**, then **See why** beside one or two of them:

| What you see | What to do |
|---|---|
| The song is not in Plex | No setting finds it. [Lidarr](integrations/lidarr) or [SLSKD](integrations/slskd) can download it |
| Plex has it, and it is only this song | Pick it with **Match in Plex**. Every later sync uses your pick |
| Strict refuses several songs because of the same words, such as `(Club Mix)`, and you accept that version | Add the words without the brackets, `club mix`, to `filterOutWords` under **Text processing** |
| Strict refuses the right songs because of their length | Lower `duration:similarity>=0.65` in the **Match filters**. Every sync then searches for those songs again |
| A playlist holds remixes or live versions you did not ask for | Click **Use Strict** |

Then click **Search again** on the playlist's page to see what changed.

- **Text processing:** never add words such as `live`, `mix` or `remix`. Strict could then no longer tell those versions apart, and `live` is also cut out of `Alive`.
- **Search approaches:** keep all five. With fewer, a search is faster and can find less. **Fast** uses only the first one.

---

## Analyzing Unmatched Tracks

When a song is not getting matched, you can analyze the track under **Settings → Test a song**.

![Track Analyzer](assets/images/track_analyzer.jpg)

This shows you exactly what is going on and helps identify why a track couldn't be found.

---

## Missing Songs

On a playlist's page, **View missing songs** shows the songs that were not found. There you can:

- Download their Spotify links as a text file, for a playlist from Spotify
- Look them up on Tidal (requires [Tidal credentials](installation#3-tidal-api-credentials-optional))
- Send missing albums to [Lidarr](integrations/lidarr) for automatic download
- Search via [SLSKD](integrations/slskd) for P2P downloads
- Match one by hand with **Match in Plex**, which searches your library for it

### Matching by hand

A song you pick with **Match in Plex** is used by every sync from then on, for playlists and for albums, and it leaves the missing lists at once. Its Lidarr album request is dropped only when no other missing song still needs that album. Lidarr and SLSKD themselves are not touched, so anything already downloading or seeding stays as it is.

---

## Spotify API Limitations

Due to changes to Spotify's Web API (November 2024), many public Spotify-owned playlists can no longer be accessed through the official API. To work around these limitations, this project leverages [SpotifyScraper](https://github.com/AliAkhtari78/SpotifyScraper) for extracting playlist data.

### Limitations

| Limitation | Details |
|------------|---------|
| Rate limiting | Large numbers of requests may be throttled |

Full playlists are fetched through SpotifyScraper (`max_tracks: null`), and through the official API with pagination for user playlists and manual imports (`/import/[id]` with `?full=1`).

---

## Performance & Caching

Most API requests to Plex and Tidal take time, so data is cached extensively.

### How Caching Works

- Each load checks a saved match against Plex first. A match Plex no longer has is dropped, as is an automatic match whose length does not fit the song or a title match of another version (a remix for the original)
- On a playlist, a saved match that passes is reused, and a song left with no match is searched again. A match not made by hand is also searched again by the first sync, or playlist load without fast search, after it turns a week old
- An album is searched again on every load and sync: a saved hand pick or ISRC match that passes takes the place of the search's match, and other saved matches are not used
- When reloading an existing playlist, songs with no saved match are searched, and so are saved matches due their weekly search (above)
- Requests are made in sets of 5 tracks at a time
- You can interrupt the process - matched songs are saved immediately

### Removing Cache

All cached data is stored in `track_links.json` in the storage folder.

**Options:**
1. Delete `track_links.json` to remove all cached matches
2. Click **Search again** on the playlist's page to search again for every song not matched by hand. A saved match that passes the check against Plex (above) stays when the new search finds nothing, and an ISRC match (the exact recording) stays unless another ISRC match replaces it

### Large Playlists

When you open a playlist of over 100 songs, the app asks how to match it. **Fast** scans your library using only the first search approach for better performance. A fast load leaves saved matches due their weekly search to the next sync, so a one-approach search cannot replace them. **Search again** after a fast load still searches every song not matched by hand, with that one approach, and a match it finds replaces a saved one as described under Removing Cache.

{: .note }
Any matched songs are cached, so there is little harm to interrupting the process. The next sync reuses them.
