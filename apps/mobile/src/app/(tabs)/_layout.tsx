import { Tabs } from "expo-router";
import { CalendarIcon, PersonIcon, TempleIcon, TicketIcon, VeenaIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { Platform } from "react-native";
import { useColors, withFont } from "@/lib/theme";

export default function TabsLayout() {
  const c = useColors();
  const { t, locale } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerTitleStyle: withFont({ fontWeight: "700", fontSize: 22 }, "display"),
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.border,
          // On the web build the bar has no safe-area inset, so give the labels room.
          ...(Platform.OS === "web" ? { height: 70, paddingTop: 6, paddingBottom: 12 } : null),
        },
        tabBarLabelStyle: withFont({ fontSize: 11, fontWeight: "600" }),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("web.navTemples"),
          tabBarLabel: t(locale === "ta" ? "app.temple" : "web.navTemples"),
          headerShown: false,
          tabBarIcon: ({ color }) => <TempleIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="narad"
        options={{
          title: t("narad.title"),
          tabBarIcon: ({ color }) => <VeenaIcon color={color} size={26} />,
        }}
      />
      <Tabs.Screen
        name="festivals"
        options={{ title: t("web.navFestivals"), tabBarIcon: ({ color }) => <CalendarIcon color={color} /> }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: t("bookings.title"),
          tabBarLabel: t("bookings.tabShort"),
          tabBarIcon: ({ color }) => <TicketIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t("account.title"),
          tabBarLabel: t("account.link"),
          tabBarIcon: ({ color }) => <PersonIcon color={color} />,
        }}
      />
    </Tabs>
  );
}
