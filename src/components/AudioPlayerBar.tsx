import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { loadWebAudioBlob } from '../storage/webAudioStore';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { formatDuration } from '../utils/format';

interface AudioPlayerBarProps {
  uri: string;
  fallbackDurationSec?: number;
}

const SPEED_OPTIONS = [1.0, 1.25, 1.5, 2.0];
const IDB_PREFIX = 'idb-audio://';

export function AudioPlayerBar({ uri, fallbackDurationSec = 0 }: AudioPlayerBarProps) {
  const [playableUri, setPlayableUri] = useState<string | null>(
    uri.startsWith(IDB_PREFIX) ? null : uri
  );

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (Platform.OS === 'web' && uri.startsWith(IDB_PREFIX)) {
      const id = uri.slice(IDB_PREFIX.length);
      loadWebAudioBlob(id)
        .then((blob) => {
          if (cancelled || !blob) return;
          objectUrl = URL.createObjectURL(blob);
          setPlayableUri(objectUrl);
        })
        .catch(() => {
          if (!cancelled) setPlayableUri(null);
        });
    } else {
      setPlayableUri(uri);
    }

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [uri]);

  const player = useAudioPlayer(playableUri);
  const status = useAudioPlayerStatus(player);
  const [speedIndex, setSpeedIndex] = useState(0);

  const duration = status.duration > 0 ? status.duration : fallbackDurationSec;
  const currentTime = status.currentTime ?? 0;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const togglePlay = () => {
    if (!playableUri) return;
    if (status.playing) {
      player.pause();
    } else {
      if (duration > 0 && currentTime >= duration - 0.5) {
        player.seekTo(0);
      }
      player.play();
    }
  };

  const skipBy = (deltaSec: number) => {
    if (!playableUri) return;
    const next = Math.max(0, Math.min(duration || currentTime + deltaSec, currentTime + deltaSec));
    player.seekTo(next);
  };

  const cycleSpeed = () => {
    const nextIdx = (speedIndex + 1) % SPEED_OPTIONS.length;
    setSpeedIndex(nextIdx);
    player.playbackRate = SPEED_OPTIONS[nextIdx];
  };

  return (
    <View style={styles.container}>
      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => skipBy(-15)}
          accessibilityLabel="Rewind 15 seconds"
        >
          <Ionicons name="play-back" size={18} color={COLORS.ink} />
          <Text style={styles.skipLabel}>15</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.playBtn}
          onPress={togglePlay}
          accessibilityLabel={status.playing ? 'Pause recording' : 'Play recording'}
        >
          <Ionicons
            name={status.playing ? 'pause' : 'play'}
            size={20}
            color={COLORS.white}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => skipBy(15)}
          accessibilityLabel="Forward 15 seconds"
        >
          <Ionicons name="play-forward" size={18} color={COLORS.ink} />
          <Text style={styles.skipLabel}>15</Text>
        </TouchableOpacity>

        <View style={styles.progressWrap}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatDuration(currentTime)}</Text>
            <Text style={styles.timeText}>{formatDuration(duration)}</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.speedBtn} onPress={cycleSpeed}>
          <Text style={styles.speedText}>{SPEED_OPTIONS[speedIndex]}x</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 2,
  },
  skipLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  progressWrap: {
    flex: 1,
    marginHorizontal: 4,
  },
  progressTrack: {
    height: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeText: {
    fontSize: 11,
    color: COLORS.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  speedBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  speedText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
});
