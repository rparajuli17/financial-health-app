import { useEffect, useState } from "react";
import { ActivityIndicator, Button, StyleSheet, Text, TextInput, View } from "react-native";
import {
  API_BASE_URL,
  clearToken,
  fetchHealth,
  fetchMe,
  getToken,
  login,
  logout,
  saveToken,
  signup,
  type AuthUser,
} from "../lib/api";

type Phase = "loading" | "signedOut" | "signedIn";

export default function HomeScreen() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState("checking…");

  useEffect(() => {
    (async () => {
      try {
        const h = await fetchHealth();
        setHealth(`${h.status} · ${h.db.totalPings} pings`);
      } catch {
        setHealth(`unreachable at ${API_BASE_URL}`);
      }
      const token = await getToken();
      if (!token) {
        setPhase("signedOut");
        return;
      }
      try {
        setUser(await fetchMe(token));
        setPhase("signedIn");
      } catch {
        await clearToken();
        setPhase("signedOut");
      }
    })();
  }, []);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = mode === "login" ? await login(email, password) : await signup(email, password);
      await saveToken(res.token);
      setUser(res.user);
      setPassword("");
      setPhase("signedIn");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    const token = await getToken();
    if (token) {
      try {
        await logout(token);
      } catch {
        // Server unreachable — clear the local token anyway.
      }
    }
    await clearToken();
    setUser(null);
    setPhase("signedOut");
  };

  if (phase === "loading") {
    return (
      <View style={styles.container}>
        <ActivityIndicator />
        <Text style={styles.sub}>Loading…</Text>
      </View>
    );
  }

  if (phase === "signedIn" && user) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Financial Health</Text>
        <Text style={styles.sub}>Signed in as {user.email}</Text>
        <Text style={styles.sub}>
          Passkey: {user.hasPasskey ? "enrolled" : "not enrolled yet — coming in Step 6"}
        </Text>
        <Text style={styles.sub}>API: {health}</Text>
        <Button title="Log out" onPress={signOut} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{mode === "login" ? "Welcome back" : "Create your account"}</Text>
      <TextInput
        style={styles.input}
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password (12+ characters)"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={mode === "login" ? "Log in" : "Sign up"} onPress={submit} disabled={busy} />
      <Button
        title={mode === "login" ? "New here? Create an account" : "Already have an account? Log in"}
        onPress={() => {
          setMode(mode === "login" ? "signup" : "login");
          setError(null);
        }}
      />
      <Text style={styles.sub}>API: {health}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: "600" },
  sub: { fontSize: 14, color: "#555", textAlign: "center" },
  error: { fontSize: 14, color: "#b00020", textAlign: "center" },
  input: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, fontSize: 16 },
});