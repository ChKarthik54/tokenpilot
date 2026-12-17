export interface TokenEstimate { characters: number; words: number; tokens: number; exact: false; method: string; limitations: string }

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

export function estimateTokens(text: string): TokenEstimate {
  const characters = [...text].length;
  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  let tokens = 0;
  // CJK and Thai: 1 per character. Letter runs: 1 per 4 (Latin) or 2 (other scripts).
  // Digit runs: 1 per 3. Every other visible symbol: 1.
  for (const part of text.match(/[\p{L}\p{M}]+|\p{N}+|[^\s\p{L}\p{M}\p{N}]/gu) ?? []) {
    const chars = [...part];
    if (CJK.test(part)) {
      const cjk = chars.filter((c) => CJK.test(c)).length;
      tokens += cjk + Math.ceil((chars.length - cjk) / 4);
    } else if (/^\p{N}/u.test(part)) tokens += Math.ceil(chars.length / 3);
    else if (/^[\p{L}\p{M}]/u.test(part)) tokens += Math.ceil(chars.length / (/\p{Script=Latin}/u.test(part) ? 4 : 2));
    else tokens += 1;
  }
  return {
    characters, words, tokens, exact: false,
    method: "Approximate heuristic: about 4 Latin letters, 2 other letters, 3 digits, 1 CJK/Thai character or 1 symbol per token.",
    limitations: "Not a real tokenizer. Providers split text differently (newer Claude models count about 30% more than older ones). Images, system prompts and tool definitions are not counted.",
  };
}
