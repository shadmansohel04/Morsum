import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, useColorScheme, View } from 'react-native';
import { validateToken } from "@/constants/func";
import { Colors } from '@/constants/Colors';

export default function RootLayout() {
  const router = useRouter();
  const opacity = useRef(new Animated.Value(0)).current;

  const colorScheme = useColorScheme();
  const colors = colorScheme === 'dark' ? Colors.dark : Colors.light;
  const styles = createStyles(colors);

  useEffect(() => {
    let isMounted = true;
    let timerId = null;

    Animated.timing(opacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();

    const minDelay = new Promise((resolve) => {
      timerId = setTimeout(resolve, 1000);
    });

    const bootstrap = async () => {
      try {
        const [isAuthorized] = await Promise.all([validateToken(), minDelay]);
        if (!isMounted) return;

        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          if (!isMounted) return;
          router.replace(isAuthorized ? '/(tabs)' : '/(uauth)');
        });
      } catch {
        if (isMounted) {
          router.replace('/(uauth)');
        }
      }
    };

    bootstrap();

    return () => {
      isMounted = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [opacity, router]);

  return (
    <View style={styles.container}>
      <Animated.Text style={[styles.text, { opacity, color: colors.textColor }]}>
        Morsum
      </Animated.Text>
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      flex: 1,
      backgroundColor: colors.background,
    },
    text: {
      fontSize: 50,
      fontWeight: '600'
    },
  });
}
