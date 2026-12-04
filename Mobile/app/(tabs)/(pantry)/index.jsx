import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  ActivityIndicator, 
  RefreshControl,
  useColorScheme
} from 'react-native';
import Constants from "expo-constants";
import AsyncStorage from '@react-native-async-storage/async-storage';

import AnimatedHeroJar from './(comp)/spotlightJar';
import CompletedJarCard from './(comp)/pastJar';
import { format } from '../../../constants/dateHelper';
import { DARKTHEME, LIGHTTHEME } from "../../../constants/Colors";
import { fetchWithTimeout } from "../../../constants/func";

const backendURI = Constants.expoConfig?.extra?.backendURI;

const RADII = {
  sm: 8,
  md: 16,
  lg: 24,
  hero: 32,
  pill: 100,
};

const MONTHS_PER_LOAD = 12;

export default function MyPantryScreen() {
  const [jars, setJars] = useState([]);
  const [heroJar, setHeroJar] = useState({ month: '...', year: '', days: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);
  const [morsels, setMorsels] = useState(null);

  const monthsOffsetRef = useRef(0);
  const databaseOffsetRef = useRef(0);
  const availableJarsRef = useRef({});
  const hasReachedEndRef = useRef(false);
  const canPullRef = useRef(true);
  const joinDateRef = useRef(null);
  const morselsRef = useRef(null);
  const isFetchingRef = useRef(false);
  const generationRef = useRef(0);

  const isdark = useColorScheme() === "dark";
  const THEME = isdark ? DARKTHEME : LIGHTTHEME;
  const styles = createStyles(THEME, isdark);

  const loadMoreMonths = useCallback(async (isRefresh = false) => {
    if (!isRefresh && (isFetchingRef.current || hasReachedEndRef.current)) return;

    const generation = isRefresh ? ++generationRef.current : generationRef.current;
    isFetchingRef.current = true;

    if (isRefresh) {
      hasReachedEndRef.current = false;
      setHasReachedEnd(false);
    } else {
      setIsLoading(true);
    }

    try {
      let joinDate = joinDateRef.current;

      if (!joinDate) {
        const date = await AsyncStorage.getItem("createdat");
        if (date) {
          const parsed = new Date(date);
          joinDate = Number.isNaN(parsed.getTime()) ? new Date("2025-01-01") : parsed;
        } else {
          joinDate = new Date("2025-01-01");
        }
        joinDateRef.current = joinDate;
      }

      const boundedJoinDate = new Date(joinDate.getFullYear(), joinDate.getMonth() - 2, 1);

      let currentAvailableJars = isRefresh ? {} : { ...availableJarsRef.current };
      let currentDatabaseOffset = isRefresh ? 0 : databaseOffsetRef.current;
      const currentMonthsOffset = isRefresh ? 0 : monthsOffsetRef.current;
      let currentCanPull = isRefresh ? true : canPullRef.current;

      if (Object.keys(currentAvailableJars).length < 3 && currentCanPull) {
        const jwt = await AsyncStorage.getItem("jwt");
        if (jwt) {
          const response = await fetchWithTimeout(
            `${backendURI}/Post/getJars?offsetParam=${currentDatabaseOffset}&total=${isRefresh ? true : morselsRef.current === null}`,
            {
              headers: { Authorization: jwt },
            }
          );

          if (generation !== generationRef.current) return;

          if (response.ok) {
            const responseJSON = await response.json();
            if (generation !== generationRef.current) return;

            const fetchedJars = responseJSON?.jars && typeof responseJSON.jars === "object"
              ? responseJSON.jars
              : {};

            if (isRefresh || morselsRef.current === null) {
              morselsRef.current = responseJSON?.total ?? 0;
              setMorsels(morselsRef.current);
            }

            if (Object.keys(fetchedJars).length === 0) {
              currentCanPull = false;
              if (isRefresh) {
                currentDatabaseOffset = 0;
              }
            } else {
              currentAvailableJars = { ...currentAvailableJars, ...fetchedJars };
              currentDatabaseOffset += 1;
            }
          } else {
            currentCanPull = false;
          }
        } else {
          currentCanPull = false;
        }
      }

      if (generation !== generationRef.current) return;

      const newItems = [];
      let hitJoinDate = false;
      const currentDate = new Date();

      if (currentMonthsOffset === 0) {
        const currentMonthName = currentDate.toLocaleString("en-US", {
          month: "long",
        });
        const currentYear = currentDate.getFullYear();
        const currentKey = `${currentMonthName} ${currentYear}`;

        let currentDays = 0;
        if (currentAvailableJars[currentKey] !== undefined) {
          currentDays = currentAvailableJars[currentKey];
          delete currentAvailableJars[currentKey];
        }

        setHeroJar({
          month: currentDate
            .toLocaleString("en-US", { month: "short" })
            .toUpperCase(),
          year: currentYear.toString(),
          days: currentDays,
        });
      }

      for (let i = 0; i < MONTHS_PER_LOAD; i++) {
        const targetDate = new Date(
          currentDate.getFullYear(),
          currentDate.getMonth() - (currentMonthsOffset + i + 1),
          1
        );

        if (targetDate < boundedJoinDate) {
          hitJoinDate = true;
          break;
        }

        const monthName = targetDate.toLocaleString("en-US", {
          month: "long",
        });
        const year = targetDate.getFullYear();
        const dateKey = `${monthName} ${year}`;
        const shortMonth = targetDate
          .toLocaleString("en-US", { month: "short" })
          .toUpperCase();

        let daysFilled = 0;
        if (currentAvailableJars[dateKey] !== undefined) {
          daysFilled = currentAvailableJars[dateKey];
          delete currentAvailableJars[dateKey];
        }

        newItems.push({
          id: dateKey,
          month: shortMonth,
          year: year,
          days: daysFilled,
        });
      }

      availableJarsRef.current = currentAvailableJars;
      databaseOffsetRef.current = currentDatabaseOffset;
      monthsOffsetRef.current = currentMonthsOffset + newItems.length;
      canPullRef.current = currentCanPull;

      setJars(isRefresh ? newItems : (prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...newItems.filter((item) => !seen.has(item.id))];
      });

      if (hitJoinDate) {
        hasReachedEndRef.current = true;
        setHasReachedEnd(true);
      } else if (isRefresh) {
        hasReachedEndRef.current = false;
        setHasReachedEnd(false);
      }
    } catch (error) {
      console.error(error);
    } finally {
      if (generation === generationRef.current) {
        isFetchingRef.current = false;
        setIsLoading(false);
        if (isRefresh) {
          setRefreshing(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    loadMoreMonths(false);
  }, [loadMoreMonths]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadMoreMonths(true);
  }, [loadMoreMonths]);

  const renderHeader = () => (
    <View>
      <View style={styles.heroSection}>
        <View style={styles.heroJarContainer}>
          {heroJar.year !== "" ? (
            <AnimatedHeroJar month={heroJar.month} year={heroJar.year} filled={heroJar.days} />
          ) : null}
        </View>

        <Text style={styles.heroTitle}>This Month&apos;s Jar</Text>
        <Text style={styles.heroSub}>{format(heroJar.month, heroJar.year, heroJar.days)}</Text>
        <Text style={styles.heroDesc}>
          Keep the streak alive.
        </Text>
      </View>

      <View style={styles.completedSectionHeader}>
        <Text style={styles.sectionTitle}>Past Jars</Text>
      </View>
    </View>
  );

  const renderFooter = () => (
    <View style={styles.footerContainer}>
      {isLoading && !hasReachedEnd && !refreshing ? (
        <ActivityIndicator size="small" color={THEME.accent} style={{ marginVertical: 20 }} />
      ) : null}
      
      <View style={styles.statsCard}>
        <View>
          <Text style={styles.statsLabel}>PANTRY LIFETIME</Text>
          <Text style={styles.statsValue}>{morsels ?? 0} Morsels</Text>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={jars}
        keyExtractor={(item) => item.id}
        numColumns={2}
        renderItem={({ item }) => <CompletedJarCard jar={item} />}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        columnWrapperStyle={styles.rowWrapper}
        onEndReached={() => loadMoreMonths(false)}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={THEME.accent}
            colors={[THEME.accent]}
          />
        }
      />
    </View>
  );
}

function createStyles(THEME){
 return(
    StyleSheet.create({
      container: {
        flex: 1,
        backgroundColor: THEME.bg,
      },
      scrollContent: {
        paddingBottom: 40,
      },
      heroSection: {
        marginTop: 32,
        alignItems: 'center',
      },
      heroJarContainer: {
        width: 240,
        height: 280,
        alignItems: 'center',
        justifyContent: 'center',
      },
      heroTitle: {
        fontFamily: 'PlusJakartaSans-Bold',
        fontWeight: '700',
        fontSize: 22,
        color: THEME.text,
        marginTop: 24,
      },
      heroSub: {
        fontFamily: 'Inter-ExtraBold',
        fontWeight: '800',
        fontSize: 11,
        color: THEME.accent,
        letterSpacing: 1.65,
        marginTop: 8,
        textTransform: 'uppercase'
      },
      heroDesc: {
        fontFamily: 'BeVietnamPro-Regular',
        fontWeight: '400',
        fontSize: 14,
        lineHeight: 20,
        color: THEME.textSoft,
        opacity: 0.7,
        marginTop: 12,
        textAlign: 'center',
        paddingHorizontal: 48,
      },
      completedSectionHeader: {
        marginTop: 48,
        marginBottom: 20,
        paddingHorizontal: 24,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
      },
      sectionTitle: {
        fontFamily: 'PlusJakartaSans-Bold',
        fontWeight: '700',
        fontSize: 18,
        color: THEME.text,
      },
      rowWrapper: {
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        marginBottom: 16,
      },
      footerContainer: {
        paddingBottom: 20,
      },
      statsCard: {
        marginTop: 20,
        marginHorizontal: 24,
        backgroundColor: THEME.surfaceElevated,
        borderRadius: RADII.md,
        padding: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      statsLabel: {
        fontFamily: 'Inter-Bold',
        fontWeight: '700',
        fontSize: 10,
        color: THEME.textSoft,
        opacity: 0.5,
        letterSpacing: 1.0,
        textTransform: 'uppercase',
      },
      statsValue: {
        fontFamily: 'PlusJakartaSans-ExtraBold',
        fontWeight: '800',
        fontSize: 28,
        color: THEME.text,
        marginTop: 4,
      },
    })
 ) 
}