import Slider from '@react-native-community/slider';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout, useTopInset } from '@/lib/layout';
import { hz } from '@/lib/format';
import { usePlayer, type ModeChoice } from '@/audio/player';
import { bandFor } from '@/audio/programs';
import { SwipeBack } from '@/components/swipe-back';
import { EdgeFade } from '@/components/edge-fade';
import { Glow, OrbFill } from '@/components/glow';
import {
  IconBack,
  IconBreath,
  IconHaptic,
  IconHeadphones,
  IconPause,
  IconPlay,
  IconSpeaker,
  IconStop,
} from '@/components/icons';
import { Glass, IconButton, PillButton, Row, Segmented, T } from '@/components/ui';
import { formatClock } from '@/lib/date';
import { pulse, setHapticsEnabled, tap } from '@/lib/haptics';
import { useSettings } from '@/lib/settings';
import { Parallax, TiltView } from '@/lib/motion';
import { colors, fonts } from '@/theme/tokens';

const BREATH = [
  { key: 'inhale', sec: 4 },
  { key: 'hold', sec: 7 },
  { key: 'exhale', sec: 8 },
] as const;

export default function SessionScreen() {
  return (
    <SwipeBack>
      <Session />
    </SwipeBack>
  );
}

function Session() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const p = usePlayer();
  const [breathing, setBreathing] = useState(false);
  const { prefs, update } = useSettings();
  const toggleHaptics = () => {
    const on = !prefs.haptics;
    update({ haptics: on });
    // confirm "on" with a knock right away (the setting itself syncs a moment later)
    if (on) {
      setHapticsEnabled(true);
      tap();
    }
  };
  const layout = useLayout();
  // unfolded foldable / tablet in landscape: orb on the left, controls on the right
  const twoPane = layout.wide && layout.landscape;
  // cover screens and short phones: a smaller orb so the controls still fit
  // phones: the orb shrinks so orb + mixer end above the pinned play / pause / stop row
  const orbScale = twoPane
    ? 1
    : layout.height < 720
      ? 0.56
      : layout.height < 800
        ? 0.68
        : layout.height < 900
          ? 0.74
          : layout.height < 960
            ? 0.78
            : 1;

  if (!p.program) {
    if (p.finishedSeconds != null)
      return (
        <Done seconds={p.finishedSeconds} tint={p.finishedColor ?? colors.violet} onClose={() => router.back()} />
      );
    // the sound is being set up (or could not start): only the way back
    return (
      <View style={[styles.root, { paddingHorizontal: 20, paddingTop: top + 8 }]}>
        <IconButton accessibilityLabel={t('common.back')} onPress={() => router.back()}>
          <IconBack />
        </IconButton>
      </View>
    );
  }

  const band = bandFor(p.beat);
  // a mix without brainwaves: show what is really playing instead of a silent beat
  const noBeat = !!p.program.noBeat;
  const tones = p.solfeggio.length ? `${p.solfeggio.join(' + ')} Hz` : null;
  const backgroundName = t(`backgrounds.${p.background}`);
  const remaining = p.total > 0 ? p.total - p.elapsed : null;
  const left = p.program.carrier - p.beat / 2;
  const right = p.program.carrier + p.beat / 2;

  // play / pause / stop: on phones pinned above the bottom edge, so they are never pushed off screen
  const controls = (
    <Row style={{ marginTop: twoPane ? 'auto' : 0, justifyContent: 'space-between', paddingHorizontal: 8 }}>
      <IconButton
        size={52}
        accessibilityLabel={t('player.breathe')}
        onPress={() => setBreathing((b) => !b)}
        style={breathing ? { borderColor: colors.violet, backgroundColor: 'rgba(139,92,246,0.25)' } : undefined}>
        <IconBreath />
      </IconButton>
      <IconButton
        size={84}
        accessibilityLabel={p.playing ? t('player.pause') : t('player.play')}
        onPress={p.togglePause}
        style={styles.mainBtn}>
        {p.playing ? <IconPause /> : <IconPlay size={26} color={colors.ink} />}
      </IconButton>
      <IconButton size={52} accessibilityLabel={t('player.stop')} onPress={() => p.stop()}>
        <IconStop />
      </IconButton>
    </Row>
  );
  const controlsSpace = 84 + Math.max(insets.bottom, 16) + 28;

  return (
    <View style={styles.root}>
      {/* scrolls when the screen is too short for orb + controls (foldables, landscape, small phones) */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingTop: top + 8,
          paddingBottom: twoPane ? insets.bottom + 16 : controlsSpace + 12,
        }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton accessibilityLabel={t('common.back')} onPress={() => router.back()}>
            <IconBack />
          </IconButton>
          <T v="small">{t('player.nowTuning')}</T>
          <IconButton
            accessibilityLabel={t('player.haptics')}
            accessibilityRole="switch"
            accessibilityState={{ checked: prefs.haptics }}
            onPress={toggleHaptics}
            style={
              prefs.haptics ? { borderColor: colors.violet, backgroundColor: 'rgba(139,92,246,0.25)' } : undefined
            }>
            <IconHaptic off={!prefs.haptics} color={prefs.haptics ? colors.text : colors.textMuted} />
          </IconButton>
        </Row>

        <View style={twoPane ? styles.panes : styles.single}>
          <View style={twoPane ? styles.paneLeft : undefined}>
            <View style={orbScale < 1 ? { height: 296 * orbScale, justifyContent: 'center' } : undefined}>
              <View style={orbScale < 1 ? { transform: [{ scale: orbScale }] } : undefined}>
                <PulsingOrb
                  value={noBeat ? (tones ? `${p.solfeggio[0]}` : null) : hz(p.beat, i18n.language)}
                  label={noBeat ? (tones ? 'Solfeggio' : backgroundName) : t(`bands.${band}.name`)}
                  playing={p.playing}
                  tint={p.program.color}
                  breathing={breathing}
                  haptics={prefs.haptics}
                />
              </View>
            </View>
            <View style={{ alignItems: 'center' }}>
              <T style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 40 }}>
                {t(`programs.${p.program.id}.name`)}
              </T>
              <T v="small" style={{ marginTop: 6, textAlign: 'center' }}>
                {[
                  noBeat
                    ? null
                    : p.mode === 'binaural'
                      ? `${t('player.left')} ${hz(left, i18n.language)} Hz · ${t('player.right')} ${hz(right, i18n.language)} Hz`
                      : `${p.program.carrier} Hz · ${hz(p.beat, i18n.language)} Hz ${t('player.isochronic').toLowerCase()}`,
                  tones,
                  noBeat && p.background !== 'none' ? backgroundName : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </T>
            </View>
          </View>
          <View style={twoPane ? styles.paneRight : styles.fill}>
            <Progress elapsed={p.elapsed} total={p.total} color={p.program.color} />
            <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <T v="small">{formatClock(p.elapsed)}</T>
              <T v="small">{remaining != null ? formatClock(remaining) : t('common.endless')}</T>
            </Row>

            {!noBeat && (
              <View style={{ marginTop: 14, gap: 8 }}>
                <Segmented<ModeChoice>
                  value={p.modeChoice}
                  onChange={p.setModeChoice}
                  options={[
                    { value: 'auto', label: t('player.auto') },
                    { value: 'binaural', label: t('player.binaural') },
                    { value: 'isochronic', label: t('player.isochronic') },
                  ]}
                />
                <Row gap={6} style={{ justifyContent: 'center' }}>
                  {p.headphones ? <IconHeadphones /> : <IconSpeaker />}
                  <T v="small" style={{ fontSize: 12 }}>
                    {/* the hint already names the device it fits, so only name the output when it is the other one */}
                    {p.headphones === (p.mode === 'binaural')
                      ? ''
                      : `${p.headphones ? t('player.headphones') : t('player.speaker')} · `}
                    {p.mode === 'binaural' ? t('player.binauralHint') : t('player.isochronicHint')}
                  </T>
                </Row>
              </View>
            )}

            <Glass style={{ marginTop: 12, gap: 6, paddingVertical: 10 }}>
              {!noBeat && (
                <MixSlider
                  label={t('player.beat')}
                  value={p.mix.beat}
                  color={colors.violet}
                  onChange={(v) => p.setMix({ ...p.mix, beat: v })}
                />
              )}
              <MixSlider
                label={t('player.solfeggio')}
                value={p.mix.solfeggio}
                color={colors.pink}
                onChange={(v) => p.setMix({ ...p.mix, solfeggio: v })}
              />
              <MixSlider
                label={t('player.background')}
                value={p.mix.background}
                color={colors.mint}
                onChange={(v) => p.setMix({ ...p.mix, background: v })}
              />
            </Glass>

            {twoPane && controls}
          </View>
        </View>
      </ScrollView>
      <EdgeFade side="top" size={top + 10} strength={0.95} />
      {!twoPane && (
        <View pointerEvents="box-none" style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <EdgeFade side="bottom" size={controlsSpace + 8} strength={1} />
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', zIndex: 6 }}>{controls}</View>
        </View>
      )}
    </View>
  );
}

function MixSlider({
  label,
  value,
  color,
  onChange,
}: {
  label: string;
  value: number;
  color: string;
  onChange: (v: number) => void;
}) {
  return (
    <Row gap={10}>
      <T v="small" style={{ width: 84 }} numberOfLines={1}>
        {label}
      </T>
      <Slider
        style={{ flex: 1, height: 36 }}
        minimumValue={0}
        maximumValue={1}
        value={value}
        onValueChange={onChange}
        minimumTrackTintColor={color}
        maximumTrackTintColor="rgba(255,255,255,0.15)"
        thumbTintColor={colors.text}
        accessibilityLabel={label}
      />
      <T v="small" style={{ width: 40, textAlign: 'right' }}>
        {Math.round(value * 100)}%
      </T>
    </Row>
  );
}

function Progress({ elapsed, total, color }: { elapsed: number; total: number; color: string }) {
  const bars = useMemo(
    () => Array.from({ length: 34 }, (_, i) => Math.round(8 + 24 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21)))),
    [],
  );
  const frac = total > 0 ? Math.min(1, elapsed / total) : (elapsed % 60) / 60;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.bars}>
      {bars.map((h, i) => (
        <View
          key={i}
          style={{
            width: 4,
            height: h,
            borderRadius: 2,
            backgroundColor: i / bars.length < frac ? color : 'rgba(255,255,255,0.18)',
          }}
        />
      ))}
    </View>
  );
}

function PulsingOrb({
  value,
  label,
  playing,
  tint,
  breathing,
  haptics,
}: {
  /** the big number in Hz; null = only the label */
  value: string | null;
  label: string;
  playing: boolean;
  tint: string;
  breathing: boolean;
  haptics: boolean;
}) {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const [phase, setPhase] = useState(0);
  // the breathing guide always starts with breathing in
  const [wasBreathing, setWasBreathing] = useState(breathing);
  if (wasBreathing !== breathing) {
    setWasBreathing(breathing);
    setPhase(0);
  }

  useEffect(() => {
    if (reduce || !playing) {
      scale.value = withTiming(1, { duration: 300 });
      return;
    }
    if (breathing) {
      const step = BREATH[phase];
      scale.value = withTiming(step.key === 'inhale' ? 1.12 : step.key === 'exhale' ? 0.9 : scale.value, {
        duration: step.sec * 1000,
        easing: Easing.inOut(Easing.quad),
      });
      const id = setTimeout(() => setPhase((x) => (x + 1) % BREATH.length), step.sec * 1000);
      return () => clearTimeout(id);
    }
    scale.value = 0.96;
    scale.value = withRepeat(withTiming(1.04, { duration: 2500, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduce, playing, breathing, phase, scale]);

  // felt rhythm while the sound plays: a soft knock each time the orb swells, or one per breathing phase
  useEffect(() => {
    if (!haptics || !playing) return;
    if (breathing) {
      pulse(BREATH[phase].key === 'inhale' ? 'medium' : BREATH[phase].key === 'hold' ? 'soft' : 'light');
      return;
    }
    pulse('soft');
    const id = setInterval(() => pulse('soft'), 5000);
    return () => clearInterval(id);
  }, [haptics, playing, breathing, phase]);

  const orbStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <TiltView max={14} style={styles.orbWrap}>
      <Parallax depth={-10} style={styles.center}>
        <Glow color={tint} size={340} opacity={0.45} />
      </Parallax>
      <View style={[styles.ring, { inset: 0 }]} />
      <Parallax depth={4} style={[styles.ring, { inset: 24, borderStyle: 'dashed' }]}>
        <View />
      </Parallax>
      <Parallax depth={10} style={styles.center}>
        <Animated.View style={[styles.orb, { shadowColor: tint }, orbStyle]}>
          <OrbFill size={190} tint={tint} />
        </Animated.View>
      </Parallax>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        {breathing && playing ? (
          <T style={[styles.orbText, { fontFamily: fonts.bold, fontSize: 26 }]}>{t(`player.${BREATH[phase].key}`)}</T>
        ) : (
          <>
            {value != null && (
              <T style={[styles.orbText, { fontFamily: fonts.bold, fontSize: 48, lineHeight: 52, letterSpacing: -1 }]}>
                {value}
                <T style={{ fontFamily: fonts.medium, fontSize: 20 }}> Hz</T>
              </T>
            )}
            <T v="eyebrow" style={[styles.orbText, { letterSpacing: 2 }]}>
              {label}
            </T>
          </>
        )}
      </View>
    </TiltView>
  );
}

function Done({ seconds, tint, onClose }: { seconds: number | null; tint: string; onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const secs = Math.round(seconds ?? 0);
  const minutes = Math.max(1, Math.round(secs / 60));
  return (
    <View
      style={[
        styles.root,
        { paddingHorizontal: 20, paddingTop: top + 60, paddingBottom: insets.bottom + 24, alignItems: 'center' },
      ]}>
      <Glow color={tint} size={420} opacity={0.45} style={{ top: 40 }} />
      <View style={{ width: 160, height: 160, marginTop: 40 }}>
        <OrbFill size={160} tint={tint} />
      </View>
      <T style={{ fontFamily: fonts.display, fontSize: 40, marginTop: 32 }}>{t('player.done')}</T>
      <T v="body" style={{ color: colors.textSoft, marginTop: 8 }}>
        {secs < 60 ? t('player.doneSubShort', { seconds: secs }) : t('player.doneSub', { minutes })}
      </T>
      <View style={{ marginTop: 'auto', alignSelf: 'stretch', gap: 10 }}>
        <PillButton
          tone="gradient"
          label={t('player.checkinNow')}
          onPress={() => {
            onClose();
            router.push('/checkin');
          }}
        />
        <PillButton tone="glass" label={t('common.close')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.night },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20 },
  fill: { flex: 1 },
  single: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  panes: {
    flex: 1,
    flexDirection: 'row',
    gap: 40,
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
    alignItems: 'center',
  },
  paneLeft: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  paneRight: { flex: 1, maxWidth: 480, alignSelf: 'stretch', justifyContent: 'center' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  orbWrap: {
    marginTop: 16,
    alignSelf: 'center',
    width: 280,
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(196,181,253,0.25)' },
  orb: {
    width: 190,
    height: 190,
    borderRadius: 95,
    overflow: 'hidden',
    shadowColor: '#A78BFA',
    shadowOpacity: 0.55,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 0 },
  },
  // light text with a dark halo: readable on the bright and the dark side of every orb colour
  orbText: {
    color: colors.text,
    textShadowColor: 'rgba(7,7,12,0.75)',
    textShadowRadius: 10,
    textShadowOffset: { width: 0, height: 1 },
  },
  bars: { marginTop: 18, height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  mainBtn: {
    backgroundColor: colors.text,
    borderWidth: 0,
    shadowColor: '#A78BFA',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
  },
});
