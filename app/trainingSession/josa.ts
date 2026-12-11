/** 받침 여부에 맞는 주격 조사를 붙인다 — "손님" → "손님이", "고객" → "고객이", "학부모" → "학부모가". */
export function withSubject(word: string): string {
  const last = word.charCodeAt(word.length - 1);
  // 한글 음절(가~힣)이 아니면 판단할 수 없으므로 "이(가)"로 둔다.
  if (Number.isNaN(last) || last < 0xac00 || last > 0xd7a3) {
    return `${word}이(가)`;
  }
  return (last - 0xac00) % 28 === 0 ? `${word}가` : `${word}이`;
}
