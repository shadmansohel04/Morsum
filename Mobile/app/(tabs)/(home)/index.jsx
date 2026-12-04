import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  RefreshControl,
  useColorScheme
} from "react-native";
import TimerStack from "./(countdown)/timerComp";
import PostCard from "./(post)/postCard";
import YesterdaysSpotlight from "./(post)/spotlight";
import { useState, useCallback, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { DARKTHEME, LIGHTTHEME } from "../../../constants/Colors";
import { fetchWithTimeout } from "../../../constants/func";

const backendURI = Constants.expoConfig?.extra?.backendURI;

export default function MorsumHomeFeed() {
  const { optional } = useLocalSearchParams();
  const [spotlight, setSpotlight] = useState({});
  const [friendData, setFriendData] = useState([]);
  const [flag, setFlag] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const requestSeqRef = useRef(0);
  const isdark = useColorScheme() === "dark";
  const THEME = isdark ? DARKTHEME : LIGHTTHEME;
  const styles = createStyles(THEME);

  const refresh = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    try {
      const jwt = await AsyncStorage.getItem("jwt");
      if (!jwt) {
        if (!hasLoadedRef.current) {
          setSpotlight({ imgurl: "nothing" });
          setFlag(false);
        }
        return;
      }

      const raw = await fetchWithTimeout(`${backendURI}/dash/getDashboardData`, {
        headers: {
          "Authorization": jwt
        }
      });

      if (reqId !== requestSeqRef.current) return;

      if (!raw.ok) {
        if (!hasLoadedRef.current) {
          setSpotlight({ imgurl: "nothing" });
          setFlag(false);
        }
        return;
      }

      const response = await raw.json();
      if (reqId !== requestSeqRef.current) return;

      hasLoadedRef.current = true;
      const friends = Array.isArray(response?.friends) ? response.friends : [];

      if (response?.spotlight) {
        setSpotlight(response.spotlight);
      } else {
        setSpotlight({
          imgurl: "nothing"
        });
      }

      if (!response?.spotlight && friends.length === 0) {
        setFlag(false);
      } else if (!response?.spotlight || friends.length === 0) {
        setFlag(true);
      } else {
        setFlag(null);
      }

      setFriendData(friends);
    } catch (error) {
      console.log(error);
      if (reqId === requestSeqRef.current && !hasLoadedRef.current) {
        setSpotlight({ imgurl: "nothing" });
        setFlag(false);
      }
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  return (
    <View style={styles.safe}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={THEME.accent}
            colors={[THEME.accent]}
          />
        }
      >
        <TimerStack flag={flag} optional={optional} />

        <YesterdaysSpotlight
          imageUri={spotlight.imgurl}
          isActive={spotlight.active}
          caption={spotlight.caption}
          likes={0}
          comments={0}
          badges={spotlight.badges}
          flavor={spotlight.flavor}
          rating={spotlight.stars}
          time={spotlight.time}
          quantity={spotlight.quant}
          homemade={spotlight.homeMade}
          date={spotlight.date}
        />

        {friendData.length > 0 ? (
          <>
            <Text style={[styles.yHeaderText, { width: "92%", alignSelf: "center", marginTop: 30, marginBottom: 16 }]}>FRIEND ACTIVITY</Text>
            {friendData.map((p, idx) => (
              <View key={p.postID ?? p.userpostid ?? p.userid ?? idx} style={{ marginBottom: 32 }}>
                <PostCard post={p} />
              </View>
            ))}
          </>
        ) : null}
        
      </ScrollView>
    </View>
  );
}

function createStyles(THEME){
  return(
    StyleSheet.create({
      safe: {
        flex: 1,
        backgroundColor: THEME.bg,
      },
      scrollContent: {
        paddingBottom: 0,
      },
      yHeaderText: {
        color: THEME.textSoft,
        opacity: 0.5,
        fontSize: 11,
        fontWeight: "700",
        fontFamily: "Inter-Bold",
        letterSpacing: 11 * 0.15,
      }
    })
  )
}