import { albumBaseTitle, albumEdition } from '../music/albumBaseTitle';
import { compareTitles } from '../music/compareTitles';
import { sameBaseTitle } from '../music/isOtherRecording';
import { titleNumbers } from '../music/titleNumbers';

// "Use Your Illusion I" and "II" are one letter apart, which no similarity threshold can see
function numbersIn(title: string) {
    const numbers = titleNumbers(title);

    return numbers.sort().join(' ');
}

const hasWords = (title: string) => /[\p{L}\p{N}]/u.test(title);

const similar = (a: string, b: string, threshold: number) => compareTitles(a, b).similarity >= threshold;

/** Whether a MusicBrainz release group is the album, judging artist and album each on their own. */
export function validateMusicBrainzMatch(artistName: string, albumName: string, mbArtistNames: string[], mbAlbumName: string, mbSecondaryTypes: string[] = [], threshold: number = 0.8) {
    // Any credited name will do: collaborators come in any order, and a renamed act is credited under either name
    const artistMatches = mbArtistNames.some(name => similar(artistName, name, threshold));
    const album = albumEdition(albumName);
    const mbAlbum = albumBaseTitle(mbAlbumName);

    // MusicBrainz marks a live album with the Live type rather than "(Live)" in its title
    if (album.live && !mbSecondaryTypes.includes('Live'))
        return false;

    // The same title with "&" for "and" scores under the threshold once "&" is dropped; "+" and "=" both fold to nothing
    const sameTitle = hasWords(album.base) && hasWords(mbAlbum) && sameBaseTitle(album.base, mbAlbum);

    return artistMatches && numbersIn(album.base) === numbersIn(mbAlbum) && (sameTitle || similar(album.base, mbAlbum, threshold));
}
