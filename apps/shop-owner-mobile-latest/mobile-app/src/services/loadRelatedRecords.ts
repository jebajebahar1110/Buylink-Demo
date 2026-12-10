export async function loadRelatedRecords<Primary, Related>(
  loadPrimary: () => Promise<Primary>,
  loadRelated: () => Promise<Related>,
) {
  const [primary, related] = await Promise.allSettled([
    Promise.resolve().then(loadPrimary),
    Promise.resolve().then(loadRelated),
  ]);
  return { primary, related };
}
