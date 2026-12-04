import { useState, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  StatusBar,
  Pressable,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePinchGesture,
} from "react-native-gesture-handler";
import { useFocusEffect, useIsFocused, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { safeBack } from "../../../../constants/func";
import { usePressGuard } from "../../../../hooks/usePressGuard";

export default function UploadScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [zoom, setZoom] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const facing = "back";
  const zoomRef = useRef(0);
  const savedZoom = useRef(0);
  const isCapturingRef = useRef(false);
  const isConfirmingRef = useRef(false);
  const awaitingConfirmRef = useRef(false);
  const isFocused = useIsFocused();
  const router = useRouter();
  const guardPress = usePressGuard();

  const resetCamera = useCallback(() => {
    setPhoto(null);
    setZoom(0);
    zoomRef.current = 0;
    savedZoom.current = 0;
  }, []);

  useFocusEffect(
    useCallback(() => {
      isConfirmingRef.current = false;
      if (!awaitingConfirmRef.current) return;

      let active = true;
      AsyncStorage.getItem("currentImage").then((val) => {
        if (!active) return;
        if (!val) {
          resetCamera();
          awaitingConfirmRef.current = false;
        }
      });

      return () => {
        active = false;
      };
    }, [resetCamera])
  );

  const pinchConfig = useMemo(
    () => ({
      runOnJS: true,
      onActivate: () => {
        savedZoom.current = zoomRef.current;
      },
      onUpdate: (e) => {
        let newZoom = savedZoom.current + (e.scale - 1) * 0.5;
        newZoom = Math.min(Math.max(newZoom, 0), 1);
        zoomRef.current = newZoom;
        setZoom(newZoom);
      },
    }),
    []
  );
  const gestures = usePinchGesture(pinchConfig);

  if (!isFocused) {
    return <View style={styles.container} />;
  }

  const confirmPicture = async () => {
    if (isConfirmingRef.current || !photo) return;
    isConfirmingRef.current = true;
    try {
      await AsyncStorage.setItem("currentImage", photo);
      awaitingConfirmRef.current = true;
      router.push("/(tabs)/(home)/(countdown)/confirmPost");
    } catch (error) {
      isConfirmingRef.current = false;
      console.log("whoops", error);
    }
  };

  const takePhoto = async () => {
    if (isCapturingRef.current || !cameraRef.current) return;
    isCapturingRef.current = true;
    setIsCapturing(true);
    try {
      const capturedPhoto = await cameraRef.current.takePictureAsync({
        quality: 1,
      });
      if (capturedPhoto?.uri) {
        setPhoto(capturedPhoto.uri);
      }
    } catch (error) {
      console.error("Error taking photo:", error);
    } finally {
      isCapturingRef.current = false;
      setIsCapturing(false);
    }
  };

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>We need your permission to use the camera.</Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
          <Text style={styles.permissionButtonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (photo) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: photo }} style={styles.fullScreenImage} />
        <View style={styles.overlay}>
          <View style={styles.header}>
            <TouchableOpacity onPress={resetCamera} style={styles.actionButton}>
              <Text style={styles.actionText}>Retake</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={confirmPicture} style={styles.actionButton}>
              <Text style={styles.actionTextBlue}>Use Photo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <View style={styles.container}>
        <Pressable
          style={{
            position: "absolute",
            top: 20,
            left: 30,
            zIndex: 10,
            justifyContent: "center",
            alignItems: "center"
          }}
          onPress={guardPress(() => safeBack(router, "/(tabs)/(home)"))}
        >
          <Text style={{
            color: "white",
            fontSize: 30
          }}>←</Text>
        </Pressable>
        <StatusBar barStyle="light-content" />

        <GestureDetector gesture={gestures}>
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing={facing}
            zoom={zoom}
            animateShutter={true}
          />
        </GestureDetector>

        <View style={styles.controlsContainer} pointerEvents="box-none">
          <TouchableOpacity
            style={[styles.shutterOuter, isCapturing && { opacity: 0.6 }]}
            onPress={takePhoto}
            disabled={isCapturing}
          >
            <View style={styles.shutterInner} />
          </TouchableOpacity>
        </View>
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "black",
  },
  camera: {
    flex: 1,
  },
  fullScreenImage: {
    ...StyleSheet.absoluteFill,
    resizeMode: "cover",
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "space-between",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  actionButton: {
    padding: 10,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 8,
  },
  actionText: {
    color: "white",
    fontSize: 18,
    fontWeight: "500",
  },
  actionTextBlue: {
    color: "#0A84FF", 
    fontSize: 18,
    fontWeight: "bold",
  },
  controlsContainer: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    paddingBottom: 40,
    justifyContent: "center",
    alignItems: "center"
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: "white",
    justifyContent: "center",
    alignItems: "center",
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "white",
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: "black",
    justifyContent: "center",
    alignItems: "center",
  },
  permissionText: {
    color: "white",
    fontSize: 16,
    marginBottom: 20,
  },
  permissionButton: {
    backgroundColor: "#0A84FF",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  permissionButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
  },
});