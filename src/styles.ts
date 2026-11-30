import { StyleSheet } from 'react-native';
import { BORDER, C, F } from './theme';

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  h1: { color: C.ink, fontSize: 28, fontFamily: F.title, letterSpacing: -0.5 },
  h2: { color: C.ink, fontSize: 18, fontFamily: F.title },
  h3: { color: C.ink, fontSize: 16, fontFamily: F.bold },
  txt: { color: C.ink, fontSize: 15, fontFamily: F.body },
  muted: { color: C.muted, fontSize: 13, fontFamily: F.body },
  label: { color: C.muted, fontSize: 12, fontFamily: F.bold, letterSpacing: 0.6 },
  num: { color: C.ink, fontFamily: F.num },
  input: {
    backgroundColor: C.card, color: C.ink, borderRadius: 12, borderWidth: BORDER, borderColor: C.ink,
    paddingHorizontal: 14, height: 50, fontSize: 16, fontFamily: F.body, marginBottom: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  pill: {
    borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start',
  },
  pillTxt: { fontSize: 12, fontFamily: F.bold, color: C.ink },
});
