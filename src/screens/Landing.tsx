import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LangToggle } from '../components/LangToggle';
import { IconUser } from '../components/Icons';
import { t } from '../i18n';
import { useLayout } from '../layout';
import { getPendingLeague } from '../invite';
import { BORDER, C, F } from '../theme';

// Landing des non-inscrits : présente le principe, puis mène à la connexion.
// Plus accessible une fois connecté ; on la revoit après « Se déconnecter ».
const IMG = {
  accueil: require('../../assets/landing/accueil.png'),
  course: require('../../assets/landing/course.png'),
  pronos: require('../../assets/landing/pronos.png'),
  ligue: require('../../assets/landing/ligue.png'),
};
const RATIO = { accueil: 481 / 840, course: 486 / 840, pronos: 489 / 700, ligue: 483 / 840 };
const YELLOW = '#FFD84D';
const MAX = 1100;

export function Landing({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const wrap = { width: '100%' as const, maxWidth: MAX, alignSelf: 'center' as const, paddingHorizontal: 20 };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#E4EBDD' }} contentContainerStyle={{ paddingBottom: insets.bottom }}>
      {/* Menu */}
      <View style={{ borderBottomWidth: BORDER, borderBottomColor: C.ink, paddingTop: insets.top, zIndex: 20 }}>
        <View style={[wrap, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, flexWrap: 'wrap' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Image source={require('../../assets/logo-mark.png')} style={{ width: 36, height: 36 }} resizeMode="contain" />
            {wide && <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink }}>Grupetto</Text>}
          </View>
          {wide && <Pressable onPress={onLogin} accessibilityRole="link"><Text style={{ fontFamily: F.semi, fontSize: 14, color: C.ink }}>{t('Je me connecte')}</Text></Pressable>}
          {wide && <Cta label={t("Je m'inscris")} onPress={onSignup} small />}
          {!wide && (
            <Pressable onPress={onLogin} accessibilityRole="link" hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D' }}>
              <IconUser size={18} />
              <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{t('Connexion')}</Text>
            </Pressable>
          )}
          <LangToggle compact={!wide} />
        </View>
      </View>

      {/* 1. Accroche : prairie, neige, boue */}
      <View style={{ backgroundColor: '#BFE0A0', borderBottomWidth: BORDER, borderBottomColor: C.ink, overflow: 'hidden' }}>
        <Hills />
        <View style={[wrap, { paddingTop: 40, paddingBottom: wide ? 110 : 90, flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: 36 }]}>
          <View style={{ flex: wide ? 1 : undefined, gap: 16, alignItems: 'flex-start', alignSelf: 'stretch', justifyContent: 'center' }}>
            {getPendingLeague() && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFFFFF' }}>
                <Check />
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.ink }}>{t('Tu es invité dans une ligue de potes')}</Text>
              </View>
            )}
            <Text style={{ fontFamily: F.title, fontSize: wide ? 68 : 40, lineHeight: wide ? 68 : 42, letterSpacing: -1.2, color: C.ink }}>{t('Les pronos cyclo-cross entre potes')}</Text>
            <Text style={{ fontFamily: F.semi, fontSize: 17, lineHeight: 25, color: '#1F2A17', maxWidth: 460 }}>{t('Crée ta ligue, pronostique chaque cross, chambre tes potes au classement.')}</Text>
            <Cta label={t('Je prends le départ')} onPress={onSignup} icon={<Flame />} />
            <Pressable onPress={onLogin} accessibilityRole="link" hitSlop={6}>
              <Text style={{ fontFamily: F.semi, fontSize: 15, color: '#1F2A17' }}>
                {t('Déjà inscrit ?')} <Text style={{ fontFamily: F.bold, color: C.ink, textDecorationLine: 'underline' }}>{t('Je me connecte')}</Text>
              </Text>
            </Pressable>
          </View>
          <View style={{ alignItems: 'center' }}>
            <View style={{ position: 'absolute', top: -24, right: 4, zIndex: 2, transform: [{ rotate: '12deg' }] }}><Checkered size={56} /></View>
            <Phone img="accueil" width={wide ? 280 : 240} height={wide ? 520 : 440} tilt="3deg" />
          </View>
        </View>
      </View>

      {/* 2. Ligue : ciel de pluie */}
      <View style={{ backgroundColor: '#CFDCE6', overflow: 'hidden' }}>
        <Rain />
        <View style={[wrap, { paddingVertical: 64, flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: 40 }]}>
          <View style={{ flex: wide ? 1 : undefined, gap: 14, alignItems: 'flex-start', alignSelf: 'stretch' }}>
            <Text style={{ fontFamily: F.title, fontSize: 30, color: C.ink }}>{t('Crée ou rejoins une ligue')}</Text>
            <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 25, color: '#1E2A33', maxWidth: 460 }}>{t('Chacun ses pronos, un classement par ligue. On va vite voir qui passe les planches et les bacs à sable à vélo.')}</Text>
            {[t('Un code à partager et tes potes te rejoignent'), t('Les pronos des autres dévoilés au départ'), t('Le classement mis à jour après chaque cross'), t('Nombre de ligues illimité')].map((x) => (
              <View key={x} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Check /><Text style={{ fontFamily: F.semi, fontSize: 15, color: C.ink, flexShrink: 1 }}>{x}</Text></View>
            ))}
            <View style={{ marginTop: 6 }}><Cta label={t('Créer ma ligue')} onPress={onSignup} /></View>
          </View>
          <Phone img="ligue" width={wide ? 340 : 280} height={wide ? 470 : 400} />
        </View>
      </View>

      {/* 3. Règles du jeu : terrain boueux */}
      <View style={{ backgroundColor: '#3B2A1C', borderTopWidth: BORDER, borderBottomWidth: BORDER, borderColor: C.ink }}>
        <View style={[wrap, { maxWidth: 900, paddingVertical: 64, gap: 44 }]}>
          <Text style={{ fontFamily: F.title, fontSize: wide ? 48 : 34, color: '#FFFFFF', textAlign: 'center' }}>{t('Les règles du jeu')}</Text>

          <View style={{ gap: 16 }}>
            <H3>{t('1 · Choisis ton vainqueur avant chaque cross')}</H3>
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
              <Step icon={<IcoNote />} title={t('Tu choisis ton coureur')} body={t('Un seul, chez les élites hommes.')} />
              <Step icon={<IcoLock />} title={t('Ça se verrouille au départ')} body={t('Et là, tu vois les choix de ta ligue.')} />
              <Step icon={<IcoFlag />} title={t("Les points tombent à l'arrivée")} body={t('Le classement bouge tout seul.')} />
            </View>
          </View>

          <View style={{ gap: 16 }}>
            <H3>{t('2 · Plus ton coureur finit devant, plus tu marques')}</H3>
            <View style={{ backgroundColor: '#EFE7DA', borderWidth: BORDER, borderColor: C.ink, borderRadius: 18, padding: 18, gap: 14 }}>
              <Bars wide={wide} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.ink, borderRadius: 12, padding: 14 }}>
                <Text style={{ fontFamily: F.title, fontSize: 22, color: '#A8E07A' }}>×2</Text>
                <Text style={{ flex: 1, fontFamily: F.semi, fontSize: 14, lineHeight: 20, color: '#FFFFFF' }}>{t("Seul de ta ligue sur ton coureur ? Tes points sont presque doublés. Oser l'outsider, ça paie.")}</Text>
              </View>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#4A3D30' }}>{t('Exemple dans une ligue de 5 joueurs :')}</Text>
              <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
                <Example initials="TN" name="Thibau Nys" who={t('Le favori · choisi par 4 joueurs sur 5')} pts={[24, 12, 5]} bg="#FFFFFF" />
                <Example initials="LS" name="Laurens Sweeck" who={t("L'outsider · tu es le seul sur 5")} pts={[36, 18, 7]} bg="#E6F4D6" />
              </View>
            </View>
          </View>

          <View style={{ gap: 16 }}>
            <H3>{t('3 · Tout pour bien choisir')}</H3>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {[[<IcoRain key="r" />, t('La météo du jour J')], [<IcoTrend key="t" />, t('La forme récente')], [<IcoPodium key="p" />, t("Les résultats de l'an dernier")], [<IcoCup key="c" />, t('Les 5 derniers vainqueurs')], [<IcoVideo key="v" />, t('Le parcours en vidéo')]].map(([ico, label]) => (
                <View key={label as string} style={{ flexGrow: 1, flexBasis: wide ? 150 : 140, backgroundColor: '#EFE7DA', borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, padding: 14, gap: 8 }}>
                  {ico}
                  <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>

      {/* 4. Installer : bac à sable */}
      <View style={{ backgroundColor: '#E8D3AE', overflow: 'hidden' }}>
        <Sand />
        <View style={[wrap, { paddingVertical: 64, gap: 26, alignItems: 'center' }]}>
          <Text style={{ fontFamily: F.title, fontSize: wide ? 30 : 24, color: C.ink, textAlign: 'center' }}>{t('Installe Grupetto sur ton téléphone en 30 secondes')}</Text>
          {wide ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 20 }}>
              {(['accueil', 'course', 'pronos', 'ligue'] as const).map((k) => <Phone key={k} img={k} width={230} height={420} />)}
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ alignSelf: 'stretch' }} contentContainerStyle={{ gap: 16, paddingRight: 4, paddingBottom: 6 }}>
              {(['accueil', 'course', 'pronos', 'ligue'] as const).map((k) => <Phone key={k} img={k} width={200} height={360} />)}
            </ScrollView>
          )}
          <Cta label={t('Je prends le départ')} onPress={onSignup} icon={<Checkered size={28} />} />
        </View>
      </View>
    </ScrollView>
  );
}

// ---------- éléments ----------
function Cta({ label, onPress, icon, small }: { label: string; onPress: () => void; icon?: React.ReactNode; small?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ height: small ? 40 : 54, paddingHorizontal: small ? 14 : 22, borderRadius: small ? 12 : 14, borderWidth: BORDER, borderColor: C.ink, backgroundColor: YELLOW, flexDirection: 'row', alignItems: 'center', gap: 10, transform: [{ translateY: pressed ? 2 : 0 }],
        shadowColor: C.ink, shadowOffset: { width: pressed ? 1 : 4, height: pressed ? 1 : 4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 0 })}>
      <Text style={{ fontFamily: F.bold, fontSize: small ? 14 : 17, color: C.ink }}>{label}</Text>
      {icon}
    </Pressable>
  );
}
function Phone({ img, width, height, tilt }: { img: keyof typeof IMG; width: number; height: number; tilt?: string }) {
  const inner = width - 6;
  return (
    <View style={{ width, height, borderWidth: 3, borderColor: C.ink, borderRadius: 26, overflow: 'hidden', backgroundColor: '#FAF6F0', transform: tilt ? [{ rotate: tilt }] : undefined,
      shadowColor: C.ink, shadowOffset: { width: 5, height: 5 }, shadowOpacity: 1, shadowRadius: 0 }}>
      <Image source={IMG[img]} style={{ width: inner, height: inner / RATIO[img] }} resizeMode="cover" />
    </View>
  );
}
const H3 = ({ children }: { children: string }) => <Text style={{ fontFamily: F.title, fontSize: 21, color: '#FFFFFF' }}>{children}</Text>;
function Step({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#EFE7DA', borderWidth: BORDER, borderColor: C.ink, borderRadius: 16, padding: 16, gap: 6 }}>
      {icon}
      <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{title}</Text>
      <Text style={{ fontFamily: F.medium, fontSize: 14, color: '#4A3D30' }}>{body}</Text>
    </View>
  );
}
function Bars({ wide }: { wide: boolean }) {
  const pts = [20, 10, 10, 4, 4, 4, 4, 4, 4, 4];
  const pos = ['1er', '2e', '3e', '4e', '5e', '6e', '7e', '8e', '9e', '10e'];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: wide ? 8 : 4, height: 180 }}>
      {pts.map((p, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          <Text style={{ fontFamily: F.title, fontSize: wide ? 15 : 11, color: C.ink }}>{p}<Text style={{ fontFamily: F.semi, fontSize: wide ? 10 : 8 }}> pts</Text></Text>
          <View style={{ alignSelf: 'stretch', height: p * 6.5, backgroundColor: i === 0 ? '#5BAE4A' : i < 3 ? '#8CC66A' : '#A9C8DE', borderWidth: BORDER, borderColor: C.ink, borderRadius: 6 }} />
          <Text style={{ fontFamily: F.semi, fontSize: wide ? 12 : 10, color: '#4A3D30' }}>{t(pos[i])}</Text>
        </View>
      ))}
    </View>
  );
}
function Example({ initials, name, who, pts, bg }: { initials: string; name: string; who: string; pts: number[]; bg: string }) {
  const cases = [t("S'il gagne"), t("S'il finit {p}", { p: t('3e') }), t("S'il finit {p}", { p: t('7e') })];
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#E4EBDD', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.title, fontSize: 13, color: C.ink }}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{name}</Text>
          <Text style={{ fontFamily: F.medium, fontSize: 13, color: '#555' }}>{who}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {pts.map((p, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, paddingVertical: 6, backgroundColor: '#FFFFFF' }}>
            <Text style={{ fontFamily: F.semi, fontSize: 11, color: '#555' }}>{cases[i]}</Text>
            <Text style={{ fontFamily: F.title, fontSize: 18, color: C.ink }}>{t('{n} pts', { n: p })}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------- décors et icônes ----------
const abs = { position: 'absolute' as const, left: 0, top: 0, width: '100%' as const, height: '100%' as const };
function Hills() {
  // flocons sur tout le ciel, collines et boue collées en bas
  return (
    <>
      <Svg style={abs} viewBox="0 0 1440 560" preserveAspectRatio="none" aria-hidden>
        <G fill="#FFFFFF" opacity={0.85}>{[[90, 60, 4], [260, 130, 3], [420, 40, 5], [640, 110, 3], [780, 50, 4], [980, 140, 3], [1180, 70, 5], [1340, 150, 3], [160, 220, 3], [560, 230, 4], [1260, 260, 4]].map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} />)}</G>
      </Svg>
      <Svg width="100%" height={230} style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 230 }} viewBox="0 290 1440 270" preserveAspectRatio="none" aria-hidden>
        <Path d="M0 390C140 330 260 380 380 350S600 260 740 310 980 410 1110 350 1320 290 1440 330V560H0Z" fill="#8CC66A" />
        <Path d="M0 470C160 440 290 480 430 455S710 410 870 450 1150 490 1300 460 1410 450 1440 455V560H0Z" fill="#6B4A2B" />
        <Path d="M0 520C200 500 400 530 600 512S1000 490 1200 515 1380 520 1440 515V560H0Z" fill="#4E351E" />
        <G fill="#6B4A2B"><Circle cx={520} cy={430} r={7} /><Circle cx={545} cy={414} r={4} /><Circle cx={980} cy={436} r={6} /><Circle cx={210} cy={440} r={5} /></G>
      </Svg>
    </>
  );
}
function Rain() {
  const d = [[60, 40], [220, 120], [380, 30], [540, 160], [700, 60], [880, 140], [1040, 40], [1220, 120], [1380, 50], [140, 300], [460, 380], [1300, 340], [820, 420], [60, 500], [1120, 500]];
  return <Svg style={abs} viewBox="0 0 1440 600" preserveAspectRatio="none" aria-hidden><G stroke="#8EA9BD" strokeWidth={3} strokeLinecap="round">{d.map(([x, y], i) => <Path key={i} d={`M${x} ${y}l-14 34`} />)}</G></Svg>;
}
function Sand() {
  const d = [[80, 90], [240, 200], [460, 60], [700, 160], [960, 80], [1180, 190], [1360, 100], [140, 560], [520, 620], [900, 580], [1300, 620]];
  return <Svg style={abs} viewBox="0 0 1440 700" preserveAspectRatio="none" aria-hidden><G fill="#CDAE7C">{d.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={3} />)}</G><Path d="M0 660C200 630 360 670 560 648S940 620 1140 650 1360 660 1440 650V700H0Z" fill="#D4B886" /></Svg>;
}
const Flame = () => <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M12 4.5c.6 3.2 4.8 5.3 4.8 10.2A4.8 4.8 0 0 1 12 19.5a4.8 4.8 0 0 1-4.8-4.8c0-2.2 1.2-3.6 2.3-4.9.3 1.6 1.1 2.7 2.1 3.1-.4-2.8.2-5.8.4-8.4Z" fill="#FF7A1A" stroke={C.ink} strokeWidth={1.8} strokeLinejoin="round" /></Svg>;
const Checkered = ({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64"><Path d="M14 6v54" stroke={C.ink} strokeWidth={4} strokeLinecap="round" /><Path d="M16 8h40v28H16Z" fill="#fff" stroke={C.ink} strokeWidth={3} /><Path d="M16 8h10v7H16Zm20 0h10v7H36ZM26 15h10v7H26Zm20 0h10v7H46ZM16 22h10v7H16Zm20 0h10v7H36ZM26 29h10v7H26Zm20 0h10v7H46Z" fill={C.ink} /></Svg>
);
const Check = () => <Svg width={20} height={20} viewBox="0 0 20 20"><Circle cx={10} cy={10} r={9} fill="#3DDC97" stroke={C.ink} strokeWidth={2} /><Path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke={C.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const ico = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: C.ink, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const IcoNote = () => <Svg {...ico}><Rect x={5} y={3.5} width={14} height={18} rx={2} fill="#E6F4D6" /><Path d="M8.5 12.5l2.5 2.5 4.5-5" /></Svg>;
const IcoLock = () => <Svg {...ico}><Rect x={5} y={10.5} width={14} height={10} rx={2} fill="#DCEBFA" /><Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></Svg>;
const IcoFlag = () => <Svg {...ico}><Path d="M6 21V3.5" /><Path d="M6 4h12v8H6Z" fill="#fff" /><Path d="M6 4h4v4H6Zm8 0h4v4h-4ZM10 8h4v4h-4Z" fill={C.ink} /></Svg>;
const IcoRain = () => <Svg {...ico}><Path d="M7 17a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 9.5 3.8 3.8 0 0 1 17.5 17Z" fill="#DCEBFA" /><Path d="M9 20l-1 2M13 20l-1 2M17 20l-1 2" /></Svg>;
const IcoTrend = () => <Svg {...ico}><Path d="M3 17l5-5 4 3 8-8" /><Path d="M15 7h5v5" /></Svg>;
const IcoPodium = () => <Svg {...ico}><Rect x={9} y={8} width={6} height={13} fill="#8CC66A" /><Rect x={3} y={12} width={6} height={9} fill="#E3E3E3" /><Rect x={15} y={14} width={6} height={7} fill="#E8C9A0" /></Svg>;
const IcoCup = () => <Svg {...ico}><Path d="M7 3.5h10V9a5 5 0 0 1-10 0Z" fill="#8CC66A" /><Path d="M12 14v4M8.5 21h7" /></Svg>;
const IcoVideo = () => <Svg {...ico}><Rect x={3} y={5} width={18} height={14} rx={3} /><Path d="M10 9l5 3-5 3Z" fill={C.ink} /></Svg>;
