import { Account, useAccount } from "../account";
import { Stack } from "expo-router";
import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_600SemiBold,
} from "@expo-google-fonts/urbanist";
import { Conversation } from "../conversation";
export default function Layout() {
  const [loaded, error] = useFonts({
    Urbanist_400Regular,
    Urbanist_600SemiBold,
  });
  if (!loaded && !error) return null;
  return (
    <Account>
      <Root />
    </Account>
  );
}
function Root() {
  const { user } = useAccount();
  return (
    <Conversation key={user?.id || "guest"}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: "#080f1a" },
        }}
      />
    </Conversation>
  );
}
