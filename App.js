import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav } from './src/components/BottomNav';
import { BuddyMascot } from './src/components/BuddyMascot';
import { TopBar } from './src/components/TopBar';
import {
  ALL_LESSONS,
  COURSE_LESSON_GROUPS,
  getCourseById,
  getCourseForLessonId,
  getLessonById,
} from './src/content/index';
import { getDailyGoalProgress } from './src/logic/dailyGoal';
import { getLevelInfo } from './src/logic/levels';
import {
  applyLessonCompletion,
  createInitialProgress,
  updateActiveCoursePreference,
  updateDailyGoalPreference,
} from './src/logic/progress';
import { getEffectiveStreak, getLocalDateKey } from './src/logic/streaks';
import { mergeProgressForSync } from './src/logic/sync';
import { AccountScreen } from './src/screens/AccountScreen';
import { BadgesScreen } from './src/screens/BadgesScreen';
import { CelebrationScreen } from './src/screens/CelebrationScreen';
import { GoalScreen } from './src/screens/GoalScreen';
import { LessonScreen } from './src/screens/LessonScreen';
import { PathScreen } from './src/screens/PathScreen';
import {
  fetchCloudProgress,
  getCurrentSession,
  saveCloudProgress,
  subscribeToAuthChanges,
} from './src/services/accountService';
import {
  loadProgress,
  resetProgress,
  saveProgress,
} from './src/storage/progressStorage';
import { COLORS, SPACING, TYPOGRAPHY } from './src/theme/tokens';

function BuddyApp() {
  const insets = useSafeAreaInsets();
  const [hydrated, setHydrated] = useState(false);
  const [progress, setProgress] = useState(() => createInitialProgress());
  const [activeTab, setActiveTab] = useState('path');
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [celebrationData, setCelebrationData] = useState(null);

  const [authUser, setAuthUser] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [syncStatus, setSyncStatus] = useState('guest');
  const [syncError, setSyncError] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const progressRef = useRef(progress);
  const displayNameRef = useRef(displayName);
  const authUserRef = useRef(authUser);
  const hydratedRef = useRef(hydrated);
  const lastSyncedUserIdRef = useRef(null);
  const androidBlurTargetRef = useRef(null);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);
  useEffect(() => {
    displayNameRef.current = displayName;
  }, [displayName]);
  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);
  useEffect(() => {
    hydratedRef.current = hydrated;
  }, [hydrated]);

  const todayKey = getLocalDateKey();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(COLORS.bg).catch(() => {});
  }, []);

  useEffect(() => {
    let mounted = true;
    loadProgress().then((loaded) => {
      if (mounted) {
        progressRef.current = loaded;
        setProgress(loaded);
        setHydrated(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    saveProgress(progress);
  }, [hydrated, progress]);

  const pushProgressToCloud = useCallback(async (nextProg, overrideName) => {
    const user = authUserRef.current;
    if (!user) {
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    const chosenName =
      typeof overrideName === 'string' ? overrideName : displayNameRef.current;
    const res = await saveCloudProgress(user.id, chosenName, nextProg);
    if (res.ok) {
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } else {
      setSyncStatus('error');
      setSyncError(res.error);
    }
  }, []);

  const syncWithCloud = useCallback(async (user, localProg, preferredName) => {
    if (!user) {
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);

    const fetched = await fetchCloudProgress(user.id);
    if (fetched.error) {
      setSyncStatus('error');
      setSyncError(fetched.error);
      return;
    }

    const resolvedName = (
      preferredName ||
      fetched.displayName ||
      user.user_metadata?.display_name ||
      displayNameRef.current ||
      ''
    ).trim();

    const merged = mergeProgressForSync(
      localProg,
      fetched.progress,
      ALL_LESSONS.length,
      getLocalDateKey(),
      new Date().toISOString(),
      {
        courseLessonGroups: COURSE_LESSON_GROUPS,
        activeCourseLessonIds: getCourseById(localProg.activeCourseId).orderedLessonIds,
      }
    );

    progressRef.current = merged;
    displayNameRef.current = resolvedName;
    setProgress(merged);
    setDisplayName(resolvedName);
    await saveProgress(merged);

    const saved = await saveCloudProgress(user.id, resolvedName, merged);
    if (saved.ok) {
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } else {
      setSyncStatus('error');
      setSyncError(saved.error);
    }
  }, []);

  // Restore Supabase session & listen for auth changes after local hydration
  useEffect(() => {
    if (!hydrated) {
      return undefined;
    }
    let mounted = true;

    getCurrentSession().then(({ user }) => {
      if (!mounted) {
        return;
      }
      if (user) {
        authUserRef.current = user;
        setAuthUser(user);
        const metaName = user.user_metadata?.display_name || '';
        setDisplayName(metaName);
        if (lastSyncedUserIdRef.current !== user.id) {
          lastSyncedUserIdRef.current = user.id;
          syncWithCloud(user, progressRef.current, metaName);
        }
      } else {
        setSyncStatus('guest');
      }
    });

    const unsubscribe = subscribeToAuthChanges((user) => {
      if (!mounted) {
        return;
      }
      authUserRef.current = user;
      setAuthUser(user);
      if (!user) {
        lastSyncedUserIdRef.current = null;
        setDisplayName('');
        setSyncStatus('guest');
        setSyncError(null);
        setLastSyncedAt(null);
        return;
      }
      const metaName = user.user_metadata?.display_name || '';
      if (lastSyncedUserIdRef.current !== user.id) {
        lastSyncedUserIdRef.current = user.id;
        syncWithCloud(user, progressRef.current, metaName);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [hydrated, syncWithCloud]);

  // Handle Android hardware back button
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (celebrationData) {
        setCelebrationData(null);
        return true;
      }
      if (activeLessonId) {
        setActiveLessonId(null);
        return true;
      }
      if (activeTab !== 'path') {
        setActiveTab('path');
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [activeLessonId, activeTab, celebrationData]);

  const handleCompleteLesson = useCallback(
    ({ lessonId, isPerfect }) => {
      const lesson = getLessonById(lessonId);
      const lessonCourse = getCourseForLessonId(lessonId);
      const { nextProgress, summary } = applyLessonCompletion(progressRef.current, {
        lessonId,
        isPerfect,
        totalLessonCount: lessonCourse.lessons.length,
        courseLessonGroups: COURSE_LESSON_GROUPS,
        activeCourseLessonIds: lessonCourse.orderedLessonIds,
        todayKey: getLocalDateKey(),
      });
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      setActiveLessonId(null);
      setCelebrationData({
        summary,
        lessonTitle: lesson?.title || 'Lesson',
      });
      if (authUserRef.current) {
        pushProgressToCloud(nextProgress);
      }
    },
    [pushProgressToCloud]
  );

  const handleSelectDailyGoal = useCallback(
    (goalXp) => {
      const next = updateDailyGoalPreference(progressRef.current, goalXp);
      progressRef.current = next;
      setProgress(next);
      if (authUserRef.current) {
        pushProgressToCloud(next);
      }
    },
    [pushProgressToCloud]
  );

  const handleSelectCourse = useCallback((courseId) => {
    const next = updateActiveCoursePreference(progressRef.current, courseId);
    progressRef.current = next;
    setProgress(next);
  }, []);

  const handleReset = useCallback(async () => {
    const initial = await resetProgress();
    progressRef.current = initial;
    setProgress(initial);
    setActiveLessonId(null);
    setCelebrationData(null);
    setActiveTab('path');
    if (authUserRef.current) {
      pushProgressToCloud(initial);
    }
  }, [pushProgressToCloud]);

  const handleAuthComplete = useCallback(
    (user, preferredName) => {
      if (!user) {
        return;
      }
      authUserRef.current = user;
      setAuthUser(user);
      lastSyncedUserIdRef.current = user.id;
      syncWithCloud(user, progressRef.current, preferredName);
    },
    [syncWithCloud]
  );

  const handleSignedOut = useCallback(() => {
    authUserRef.current = null;
    lastSyncedUserIdRef.current = null;
    setAuthUser(null);
    setDisplayName('');
    setSyncStatus('guest');
    setSyncError(null);
    setLastSyncedAt(null);
  }, []);

  const handleManualSync = useCallback(() => {
    if (authUserRef.current) {
      syncWithCloud(authUserRef.current, progressRef.current, displayNameRef.current);
    }
  }, [syncWithCloud]);

  const handleDisplayNameUpdated = useCallback(
    async (newName) => {
      displayNameRef.current = newName;
      setDisplayName(newName);
      if (authUserRef.current) {
        await pushProgressToCloud(progressRef.current, newName);
      }
    },
    [pushProgressToCloud]
  );

  if (!hydrated) {
    return (
      <View style={styles.loadingScreen}>
        <BuddyMascot size={92} mood="happy" />
        <Text style={styles.loadingTitle}>buddy</Text>
        <ActivityIndicator size="small" color={COLORS.primary} />
      </View>
    );
  }

  if (celebrationData) {
    return (
      <CelebrationScreen
        summary={celebrationData.summary}
        lessonTitle={celebrationData.lessonTitle}
        onDone={() => setCelebrationData(null)}
        onViewBadges={() => {
          setCelebrationData(null);
          setActiveTab('badges');
        }}
      />
    );
  }

  if (activeLessonId) {
    const lesson = getLessonById(activeLessonId);
    if (lesson) {
      const lessonCourse = getCourseForLessonId(lesson.id);
      return (
        <LessonScreen
          lesson={lesson}
          language={lessonCourse.language}
          onComplete={handleCompleteLesson}
          onExit={() => setActiveLessonId(null)}
        />
      );
    }
  }

  const activeCourse = getCourseById(progress.activeCourseId);
  const effectiveStreak = getEffectiveStreak(progress, todayKey);
  const levelInfo = getLevelInfo(progress.totalXp);
  const dailyInfo = getDailyGoalProgress(progress, todayKey);
  const isIOS = Platform.OS === 'ios';
  const topChromeOffset = isIOS ? insets.top + 68 : 0;
  const bottomChromeOffset = Math.max(SPACING.md, insets.bottom) + 84;

  const screensContent =
    activeTab === 'path' ? (
      <PathScreen
        course={activeCourse}
        progress={progress}
        todayKey={todayKey}
        topChromeOffset={topChromeOffset}
        bottomChromeOffset={bottomChromeOffset}
        onSelectCourse={handleSelectCourse}
        onStartLesson={setActiveLessonId}
      />
    ) : activeTab === 'badges' ? (
      <BadgesScreen
        course={activeCourse}
        progress={progress}
        todayKey={todayKey}
        topChromeOffset={topChromeOffset}
        bottomChromeOffset={bottomChromeOffset}
      />
    ) : activeTab === 'goal' ? (
      <GoalScreen
        progress={progress}
        todayKey={todayKey}
        topChromeOffset={topChromeOffset}
        bottomChromeOffset={bottomChromeOffset}
        onSelectCourse={handleSelectCourse}
        onSelectDailyGoal={handleSelectDailyGoal}
        onReset={handleReset}
      />
    ) : (
      <AccountScreen
        user={authUser}
        displayName={displayName}
        progress={progress}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        topChromeOffset={topChromeOffset}
        bottomChromeOffset={bottomChromeOffset}
        onAuthComplete={handleAuthComplete}
        onSignedOut={handleSignedOut}
        onManualSync={handleManualSync}
        onDisplayNameUpdated={handleDisplayNameUpdated}
      />
    );

  return (
    <View style={[styles.shell, !isIOS && { paddingTop: 0 }]}>
      {isIOS ? (
        <LinearGradient
          pointerEvents="none"
          colors={['#121A2E', '#0D111A', '#131729']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      {!isIOS ? (
        <TopBar
          topInset={insets.top}
          streak={effectiveStreak}
          totalXp={progress.totalXp}
          level={levelInfo.level}
          dailyXp={dailyInfo.todayXp}
          dailyGoalXp={dailyInfo.goalXp}
          dailyProgress={dailyInfo.progress}
          dailyMet={dailyInfo.isMet}
          onPressGoal={() => setActiveTab('goal')}
        />
      ) : null}

      {isIOS ? (
        <View style={styles.screenArea}>{screensContent}</View>
      ) : (
        <BlurTargetView ref={androidBlurTargetRef} style={styles.screenArea}>
          {screensContent}
        </BlurTargetView>
      )}

      {isIOS ? (
        <TopBar
          topInset={insets.top}
          streak={effectiveStreak}
          totalXp={progress.totalXp}
          level={levelInfo.level}
          dailyXp={dailyInfo.todayXp}
          dailyGoalXp={dailyInfo.goalXp}
          dailyProgress={dailyInfo.progress}
          dailyMet={dailyInfo.isMet}
          onPressGoal={() => setActiveTab('goal')}
        />
      ) : null}

      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        bottomInset={insets.bottom}
        isSignedIn={Boolean(authUser)}
        blurTargetRef={androidBlurTargetRef}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ReducedMotionConfig mode={ReduceMotion.System} />
      <StatusBar style="light" backgroundColor={COLORS.bg} />
      <BuddyApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  screenArea: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  loadingTitle: {
    ...TYPOGRAPHY.hero,
    color: COLORS.textPrimary,
    letterSpacing: 1,
  },
});
