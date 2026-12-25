import { foldedWords } from './foldedWords';

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
const CHINESE = [...'一二三四五六七八九十'];
const CHINESE_TENS = /^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/;
// The first letters of "первая", "второй", "третья" and so on
const RUSSIAN = ['перв', 'втор', 'трет', 'четв', 'пят', 'шест', 'седьм', 'восьм', 'девят', 'десят'];

// "上巻" and "下巻" are a first and a last volume; "上を向いて歩こう" is only a title
const NUMBER = /\p{Nd}+|[一二三四五六七八九十]+|[上中下前後后](?=[巻卷集編编篇冊册部])|(?<!\p{L})[上中下前後后상중하](?!\p{L})|\p{Script=Latin}+|\p{Script=Cyrillic}+/gu;
const THOUSANDS = /(?<=\d)[,.](?=\d{3}(?!\d))/g;
const YEAR = /^(?:19|20)\d{2}$/;

const placeIn = (names: string[], word: string) => String(names.indexOf(word) + 1 || '');

/** "十二" is 12 and "二十一" is 21; any other row of signs stays as it is. */
function chineseNumber(word: string) {
    const found = CHINESE_TENS.exec(word);
    if (!found)
        return placeIn(CHINESE, word) || word;

    const [, tens = '', ones = ''] = found;

    return String((CHINESE.indexOf(tens) + 1 || 1) * 10 + CHINESE.indexOf(ones) + 1);
}

function numberOf(word: string) {
    if (/^\d+$/.test(word))
        return String(Number(word));

    if (/^\p{Script=Cyrillic}/u.test(word))
        return String(RUSSIAN.findIndex(start => word.startsWith(start)) + 1 || '');

    return /^\p{Script=Latin}/u.test(word) ? placeIn(WORDS, word) || placeIn(ROMAN, word) : chineseNumber(word);
}

/** The numbers in a title, however they are written: "II", "two", "２", "二" and "2" are the same. */
export function titleNumbers(title: string) {
    return (foldedWords(title.replace(THOUSANDS, '')).match(NUMBER) ?? []).map(word => numberOf(word)).filter(Boolean);
}

/** Whether the first list has a number more often than the second. */
function hasMore(numbers: string[], others: string[]) {
    const count = (list: string[], wanted: string) => list.filter(number => number === wanted).length;

    return numbers.some(number => count(numbers, number) > count(others, number));
}

/** Whether each title has a number more often than the other: "No. 1: I" and "No. 1: II". A year may only date the master. */
export function numbersDiffer(a: string, b: string) {
    const [inA, inB] = [a, b].map(title => titleNumbers(title).filter(number => !YEAR.test(number))) as [string[], string[]];

    return hasMore(inA, inB) && hasMore(inB, inA);
}
