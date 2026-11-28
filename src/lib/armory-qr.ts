export function catalogQrNumber(value: string, origin: string): number | null {
  if (value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.origin !== origin || url.pathname !== '/silahlik' || url.username || url.password || url.hash) return null;
    const params = [...url.searchParams.entries()];
    if (params.length !== 1 || params[0][0] !== 'kayit' || !/^[1-9]\d{0,14}$/.test(params[0][1])) return null;
    return Number(params[0][1]);
  } catch { return null; }
}
