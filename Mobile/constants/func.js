import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import * as Notifications from 'expo-notifications';

const backendURI = Constants.expoConfig?.extra?.backendURI;

export const fetchWithTimeout = async (url, options = {}, timeoutMs = 45000) => {
    const controller = new AbortController();
    const externalSignal = options.signal;

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) {
            controller.abort();
        } else {
            externalSignal.addEventListener("abort", onExternalAbort);
        }
    }

    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timeoutId);
        if (externalSignal) {
            externalSignal.removeEventListener("abort", onExternalAbort);
        }
    }
};

export const safeParseJSON = (value, fallback = null) => {
    if (typeof value !== "string" || !value || value === "undefined") {
        return fallback;
    }
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};

export const safeBack = (router, fallback) => {
    if (router.canGoBack()) {
        router.back();
        return;
    }
    if (fallback) {
        router.replace(fallback);
    }
};

export const saveImageToLibrary = async (imageUri) => {
    if (!imageUri) {
        return { ok: false, reason: "missing" };
    }

    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status !== "granted") {
        return { ok: false, reason: "permission" };
    }

    const fileName = `good-eats-${Date.now()}.jpg`;
    const localUri = `${FileSystem.cacheDirectory}${fileName}`;
    let sourceUri = imageUri;

    if (!imageUri.startsWith("file://")) {
        const downloaded = await FileSystem.downloadAsync(imageUri, localUri);
        sourceUri = downloaded.uri;
    }

    await MediaLibrary.Asset.create(sourceUri);
    return { ok: true };
};

export const uploadMealPost = async ({
    imageURI,
    isHomemade,
    rating,
    description,
    flavor,
    servings,
    prepTime,
    badges = [],
}) => {
    if (!imageURI) {
        throw new Error("No image selected");
    }

    const jwt = await AsyncStorage.getItem("jwt");
    if (!jwt) {
        throw new Error("Missing authentication token");
    }

    const form = new FormData();
    form.append("frame", {
        uri: imageURI,
        name: "image.jpg",
        type: "image/jpeg",
    });

    form.append("homemade", String(isHomemade));
    form.append("stars", String(rating));
    form.append("caption", (description || "").trim());
    form.append("flavor", (flavor || "").trim());

    const trimmedServings = (servings || "").trim();
    const trimmedPrepTime = (prepTime || "").trim();
    if (trimmedServings) form.append("quant", trimmedServings);
    if (trimmedPrepTime) form.append("time", trimmedPrepTime);

    badges.forEach((b) => form.append("badges", b));

    const response = await fetchWithTimeout(
        `${backendURI}/Post/uploadPost`,
        {
            method: "POST",
            headers: { Authorization: jwt },
            body: form,
        },
        60000
    );

    if (!response.ok) {
        throw new Error(`Upload failed (${response.status})`);
    }

    await AsyncStorage.removeItem("currentImage");
    return response;
};

export const hoursFromNow = (iso) => {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return NaN;

  return Math.max(0, Math.floor((Date.now() - ms) / 36e5));
}

export const changeDailyDash = async(id)=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if (!jwt) return false
        const raw = await fetchWithTimeout(`${backendURI}/dashboard/changeSpotlight`, {
            method: "PUT",
            headers:{
                "Authorization": jwt,
                "Content-Type": "application/json"
            },
            body:JSON.stringify({
                postID: id
            })
        })
        if (!raw.ok) return false
        const response = await raw.json()
        return Boolean(response?.success)
    } catch {
        return false
    }
}

export const getDailyDash = async()=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if (!jwt) return {}
        const raw = await fetchWithTimeout(`${backendURI}/dashboard/dailyPosts`, {
            method: "GET",
            headers:{
                "Authorization": jwt,
                "Content-Type": "application/json"
            }
        })
        if (!raw.ok) return {}
        const response = await raw.json()
        if (!response?.success){
            throw Error("failed backend")
        }
        const allMine = Array.isArray(response.myself?.allPosts) ? response.myself.allPosts : []
        const main = allMine.find((each)=> each.postID === response.myself?.spotLight)
        return {
            friends: response.friends || [],
            allMine,
            spotLight: main || allMine[0]
        }
    } catch (error) {
        console.log(error)
        return {}
    }
}

export const getFriends = async()=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if (!jwt) return []
        const freindRaw = await fetchWithTimeout(`${backendURI}/user/getFreinds`, {
            method: "GET",
            headers:{
                "Authorization": jwt,
                "Content-Type": "application/json"
            }
        })
        if (!freindRaw.ok) return []
        const freinds = await freindRaw.json()
        return freinds?.freinds || []
    } catch {
        return []
    }
}

export const deleteLocation = async()=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if (!jwt) return false
        const raw = await fetchWithTimeout(`${backendURI}/user/removeLocation`,{
            method: "DELETE",
            headers:{
                "Authorization": jwt,
                "Content-Type": "application/json"
            }
        })
        if (!raw.ok) return false
        const response = await raw.json()
        return Boolean(response && response.success)
    } catch (error) {
        console.log(error)
        return false
    }
}

export const getProfileFunction = async()=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if(!jwt){
            return null
        }
        const raw = await fetchWithTimeout(`${backendURI}/user/getProfile`,{
            method: "GET",
            headers:{
                "Authorization": jwt,
                "Content-Type": "application/json"
            }
        })
        if (!raw.ok) return null
        const response = await raw.json()
        if(response && response.success){
            await AsyncStorage.setItem("profile", JSON.stringify(response.profile))
            return response.profile
        }
        return null
    } catch (error) {
        console.log(error)
        return null
    }
}

export const validateToken = async()=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if (!jwt) {
            return false
        }
        const raw = await fetchWithTimeout(`${backendURI}/user/authToken`,{
            method: "PUT",
            headers: {
                "Authorization": jwt,
                "Content-Type": "application/json"
            }
        }, 25000)
        if (!raw.ok) {
            return false
        }
        const response = await raw.json()
        if(response && response.authorized && response.newToken){
            const newToken = response.newToken
            await AsyncStorage.setItem("jwt", newToken)
            return true
        }
        return false
    } catch (error) {
        console.log(error)
        return false
    }
}

export const updateToken = async()=>{
    try {
        const jwt = await AsyncStorage.getItem("jwt")
        if (!jwt) return false

        const { status } = await Notifications.requestPermissionsAsync();
        if (status !== 'granted') return false;

        const pushToken = await AsyncStorage.getItem("pushToken")
        const {data: newToken} = await Notifications.getExpoPushTokenAsync()
        if(pushToken && pushToken === newToken){
            return false
        }
        const raw = await fetchWithTimeout(`${backendURI}/profile/notificationUpdate`,{
            method: "PUT",
            headers:{
                "Authorization": jwt,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                newToken: newToken
            })
        })
        if (!raw.ok) return false
        const response = await raw.json()
        if (response && response.success) {
            await AsyncStorage.setItem("pushToken", newToken)
            return true
        }
        return false
    } catch (error) {
        console.log(error)
        return false
    }
}