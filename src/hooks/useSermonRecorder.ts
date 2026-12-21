import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { persistRecordedAudioUri } from '../services/audioPersist';

/**
 * Automatically rotate recording into 3-minute chunks (~1.5-2.5 MB each).
 * This keeps every upload safely under both Vercel's 4.5 MB limit and
 * OpenAI's 25 MB limit, enabling unlimited 60-120+ minute sermons.
 */
export const CHUNK_DURATION_SEC = 180;

export interface RecordedAudioResult {
  /** Primary URI (first chunk) for quick preview playback */
  uri: string;
  /** Ordered list of all recorded chunk URIs */
  chunks: string[];
  durationSec: number;
}

export function useSermonRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);

  const [isRecordingSession, setIsRecordingSession] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [completedChunkCount, setCompletedChunkCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const totalElapsedRef = useRef(0);
  const segmentElapsedRef = useRef(0);
  const chunksRef = useRef<string[]>([]);
  const isRotatingRef = useRef(false);
  const isPausedRef = useRef(false);
  const stoppingRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const rotateChunk = useCallback(async () => {
    if (isRotatingRef.current || stoppingRef.current || isPausedRef.current) {
      return;
    }
    isRotatingRef.current = true;
    try {
      await recorder.stop();
      const finishedUri = recorder.uri;
      if (finishedUri && chunksRef.current[chunksRef.current.length - 1] !== finishedUri) {
        const persisted = await persistRecordedAudioUri(finishedUri);
        chunksRef.current.push(persisted);
        setCompletedChunkCount(chunksRef.current.length);
      }
      segmentElapsedRef.current = 0;

      if (!stoppingRef.current && !isPausedRef.current) {
        await recorder.prepareToRecordAsync();
        recorder.record();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to rotate recording segment.'
      );
    } finally {
      isRotatingRef.current = false;
    }
  }, [recorder]);

  const startTimer = useCallback(() => {
    clearTimer();
    intervalRef.current = setInterval(() => {
      if (isPausedRef.current || stoppingRef.current) return;
      totalElapsedRef.current += 1;
      segmentElapsedRef.current += 1;
      setElapsedSec(totalElapsedRef.current);

      if (
        segmentElapsedRef.current >= CHUNK_DURATION_SEC &&
        !isRotatingRef.current
      ) {
        void rotateChunk();
      }
    }, 1000);
  }, [clearTimer, rotateChunk]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setError(null);
    stoppingRef.current = false;
    isPausedRef.current = false;
    isRotatingRef.current = false;
    chunksRef.current = [];
    totalElapsedRef.current = 0;
    segmentElapsedRef.current = 0;
    setElapsedSec(0);
    setCompletedChunkCount(0);

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError('Microphone permission is required to record sermons.');
        return false;
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
        shouldPlayInBackground: true,
        allowsBackgroundRecording: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsPaused(false);
      setIsRecordingSession(true);
      startTimer();
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to start audio recording.';
      setError(message);
      return false;
    }
  }, [recorder, startTimer]);

  const pauseRecording = useCallback(() => {
    try {
      isPausedRef.current = true;
      recorder.pause();
      setIsPaused(true);
      clearTimer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to pause recording.');
    }
  }, [recorder, clearTimer]);

  const resumeRecording = useCallback(() => {
    try {
      isPausedRef.current = false;
      recorder.record();
      setIsPaused(false);
      startTimer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resume recording.');
    }
  }, [recorder, startTimer]);

  const stopRecording = useCallback(async (): Promise<RecordedAudioResult | null> => {
    stoppingRef.current = true;
    clearTimer();
    isPausedRef.current = false;
    setIsPaused(false);

    // Wait briefly if a segment rotation is currently completing
    let waitCycles = 0;
    while (isRotatingRef.current && waitCycles < 30) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      waitCycles += 1;
    }

    try {
      await recorder.stop();
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: false,
      });

      const finalUri = recorder.uri;
      if (finalUri && chunksRef.current[chunksRef.current.length - 1] !== finalUri) {
        const persisted = await persistRecordedAudioUri(finalUri);
        chunksRef.current.push(persisted);
      }

      const allChunks = [...chunksRef.current];
      const durationSec = Math.max(
        totalElapsedRef.current,
        Math.round((recorderState.durationMillis ?? 0) / 1000)
      );

      setIsRecordingSession(false);
      setCompletedChunkCount(allChunks.length);

      if (allChunks.length === 0) {
        setError('Recording finished without producing an audio file.');
        return null;
      }

      return {
        uri: allChunks[0],
        chunks: allChunks,
        durationSec,
      };
    } catch (err) {
      setIsRecordingSession(false);
      setError(err instanceof Error ? err.message : 'Unable to stop recording.');
      return null;
    } finally {
      stoppingRef.current = false;
    }
  }, [recorder, recorderState.durationMillis, clearTimer]);

  const isRecording = isRecordingSession || recorderState.isRecording || isPaused;

  return {
    isRecording,
    isActivelyCapturing: isRecording && !isPaused,
    isPaused,
    elapsedSec,
    /** Number of completed 3-min chunks saved so far during a live recording */
    completedChunkCount,
    error,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
  };
}
