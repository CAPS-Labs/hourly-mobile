import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";

import AnimatedNumber from "../components/AnimatedNumber";
import EmptyState from "../components/EmptyState";
import PopOnChange from "../components/PopOnChange";
import ProgressBar from "../components/ProgressBar";
import HomeCalendar from "../components/HomeCalendar";
import ShiftNotices from "../components/ShiftNotices";
import SquishyPressable from "../components/SquishyPressable";
import SubmitHoursModal from "../components/SubmitHoursModal";
import AccountMenu from "../components/AccountMenu";
import YearEndSummaryCard from "../components/YearEndSummaryCard";
import YearGoalCard from "../components/YearGoalCard";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { isAdmin } from "../domain/access";
import { loggedAtLabel } from "../domain/dates";
import { formatGoalDeadline, formatPeriodRange } from "../domain/yearGoal";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AppTabsParamList } from "../navigation/AppTabs";
import type { HomeStackParamList } from "../navigation/HomeStack";
import type { HourEntry } from "../types/models";
import { useTabTopPadding } from "../utils/useTabTopPadding";

/**
 * Landing tab. A member sees the hours totals and the way to log new hours; an
 * admin sees the organization at a glance — where the hours come from, what is
 * waiting, and what was logged lately.
 */
export default function HomeScreen() {
  const { viewerRole } = useAppState();

  return isAdmin(viewerRole) ? <AdminDashboard /> : <MemberHome />;
}

/**
 * The name, slogan and account control. The avatar is in the flow rather than
 * fixed over the page: a floating one would sit on the calendar's last column
 * while scrolling and take the taps meant for those days.
 */
function HomeHeader({ name, slogan }: { name: string; slogan: string }) {
  return (
    <View style={styles.HeaderRow}>
      <View style={styles.HeaderText}>
        <Text style={styles.OrganizationName}>{name}</Text>
        <Text style={styles.OrganizationSlogan}>{slogan}</Text>
      </View>

      <AccountMenu inline />
    </View>
  );
}

function MemberHome() {
  const { organization, organizationTotalHours, personalHours, myCalendarEvents } =
    useAppState();
  const [submitVisible, setSubmitVisible] = useState(false);
  const topPadding = useTabTopPadding();

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.Content, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
      >
        <HomeHeader name={organization.name} slogan={organization.slogan} />

        <View style={styles.StatsRow}>
          <View style={styles.StatTile}>
            <AnimatedNumber
              value={organizationTotalHours}
              format={(number) => number.toLocaleString()}
              style={styles.StatValue}
            />
            <Text style={styles.StatLabel}>Organization Total</Text>
          </View>

          <View style={styles.StatTile}>
            <AnimatedNumber value={personalHours} style={styles.StatValue} />
            <Text style={styles.StatLabel}>Your Hours</Text>
          </View>
        </View>

        <YearGoalCard />

        <SquishyPressable
          onPress={() => setSubmitVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Submit hours"
          style={styles.SubmitButton}
        >
          <Text style={styles.SubmitButtonText}>Submit Hours</Text>
        </SquishyPressable>

        <ShiftNotices />

        <HomeCalendar events={myCalendarEvents} scope="member" />
      </ScrollView>

      <SubmitHoursModal visible={submitVisible} onClose={() => setSubmitVisible(false)} />
    </View>
  );
}

function AdminDashboard() {
  const {
    organization,
    organizationTotalHours,
    hoursThisWeek,
    volunteerCount,
    organizationHoursByProject,
    recentHours,
    members,
    projects,
    opportunities,
    pendingRequestCount,
  } = useAppState();
  const { currentPeriod } = useYearGoal();
  const isFocused = useIsFocused();
  const topPadding = useTabTopPadding();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const tabs = navigation.getParent<BottomTabNavigationProp<AppTabsParamList>>();
  // The Home stack owns its own editor screen, so posting returns to the
  // calendar instead of dropping the admin off in the Projects tab.
  const postEvent = () => navigation.navigate("OpportunityEditor", {});

  const memberName = (userId: string) =>
    members.find((member) => member.id === userId)?.name ?? "A volunteer";

  const projectLabel = (entry: HourEntry) =>
    entry.projectName ||
    projects.find((project) => project.id === entry.projectId)?.name ||
    "Unposted project";

  const topProjects = organizationHoursByProject.slice(0, 4);

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.Content, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
      >
        <HomeHeader name={organization.name} slogan={organization.slogan} />

        <View style={styles.TripleRow}>
          <View style={styles.StatTile}>
            <AnimatedNumber
              value={organizationTotalHours}
              format={(number) => number.toLocaleString()}
              style={styles.StatValue}
            />
            <Text style={styles.StatLabel}>Total Hours</Text>
          </View>

          <View style={styles.StatTile}>
            <Text style={styles.StatValue}>{volunteerCount}</Text>
            <Text style={styles.StatLabel}>Volunteers</Text>
          </View>

          <View style={styles.StatTile}>
            <AnimatedNumber value={hoursThisWeek} style={styles.StatValue} />
            <Text style={styles.StatLabel}>Hours This Week</Text>
          </View>
        </View>

        <View style={styles.AttentionCard}>
          <PopOnChange
            value={pendingRequestCount}
            active={isFocused}
            style={styles.AttentionTitlePop}
          >
            <Text style={styles.AttentionTitle}>
              {pendingRequestCount > 0
                ? `${pendingRequestCount} ${pendingRequestCount === 1 ? "request is" : "requests are"} waiting`
                : "Nothing waiting on you"}
            </Text>
          </PopOnChange>
          <Text style={styles.AttentionBody}>
            {pendingRequestCount > 0
              ? "Volunteers have asked to join a project. Approve or deny them so they can sign up for shifts."
              : "Every request has been answered. New ones will appear here."}
          </Text>

          {pendingRequestCount > 0 && (
            <SquishyPressable
              onPress={() => tabs?.navigate("Projects", { screen: "Requests" })}
              accessibilityRole="button"
              accessibilityLabel="Open pending project requests"
              style={styles.AttentionButton}
            >
              <Text style={styles.AttentionButtonText}>Review requests</Text>
            </SquishyPressable>
          )}
        </View>

        <View style={styles.GoalAdminCard}>
          <View style={styles.GoalAdminMain}>
            <Text style={styles.GoalAdminKicker}>Year goal</Text>
            <Text style={styles.GoalAdminDeadline}>{formatGoalDeadline(currentPeriod)}</Text>
            <Text style={styles.GoalAdminRange}>{formatPeriodRange(currentPeriod)}</Text>
          </View>

          <SquishyPressable
            onPress={() =>
              tabs?.navigate("MyService", { screen: "GoalSettings", initial: false })
            }
            accessibilityRole="button"
            accessibilityLabel="Edit the year goal settings"
            style={styles.GoalAdminButton}
            pressedScale={0.94}
          >
            <Text style={styles.GoalAdminButtonText}>Edit goal</Text>
          </SquishyPressable>
        </View>

        <YearEndSummaryCard />

        <ShiftNotices />

        <HomeCalendar events={opportunities} scope="admin" onCreateEvent={postEvent} />

        <Text style={styles.SectionTitle}>Where hours happen</Text>

        {topProjects.length === 0 ? (
          <EmptyState
            title="No hours logged yet"
            message="Hours volunteers submit will show up here, grouped by project."
          />
        ) : (
          <View style={styles.BreakdownCard}>
            {topProjects.map((row) => (
              <View key={row.project.id} style={styles.ProjectRow}>
                <View style={styles.ProjectHeader}>
                  <Text style={styles.ProjectName}>{row.project.name}</Text>
                  <Text style={styles.ProjectHours}>
                    <AnimatedNumber value={row.hours} /> hrs
                  </Text>
                </View>

                {/* The bar is the project's share of every hour the organization
                    has logged, so its length and the hours beside it read as the
                    same fact. */}
                <ProgressBar
                  value={organizationTotalHours > 0 ? row.hours / organizationTotalHours : 0}
                  active={isFocused}
                  style={styles.BarTrack}
                  fillStyle={styles.BarFill}
                />
              </View>
            ))}
          </View>
        )}

        <Text style={styles.SectionTitle}>Recent activity</Text>

        {recentHours.length === 0 ? (
          <EmptyState
            title="Nothing submitted yet"
            message="When volunteers log hours, the newest entries will appear here."
          />
        ) : (
          recentHours.map((entry) => (
            <View key={entry.id} style={styles.ActivityCard}>
              <View style={styles.ActivityMain}>
                <Text style={styles.ActivityName}>{memberName(entry.userId)}</Text>
                <Text style={styles.ActivityProject}>{projectLabel(entry)}</Text>
              </View>

              <View style={styles.ActivityMeta}>
                <Text style={styles.ActivityHours}>{entry.hours} hrs</Text>
                <Text style={styles.ActivityWhen}>{loggedAtLabel(entry.createdAt)}</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  HeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  HeaderText: {
    flex: 1,
  },
  OrganizationName: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  OrganizationSlogan: {
    color: Colors.secondaryText,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 8,
  },
  StatsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 26,
  },
  TripleRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 26,
  },
  StatTile: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  StatValue: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
  },
  StatLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  SubmitButton: {
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    shadowColor: Colors.shadow,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  SubmitButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  AttentionCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
  },
  GoalAdminCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  GoalAdminMain: {
    flex: 1,
  },
  GoalAdminKicker: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  GoalAdminDeadline: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    marginTop: 4,
  },
  GoalAdminRange: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 4,
  },
  GoalAdminButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  GoalAdminButtonText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  AttentionTitlePop: {
    alignSelf: "flex-start",
  },
  AttentionTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  AttentionBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  AttentionButton: {
    alignSelf: "flex-start",
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 18,
    marginTop: 14,
  },
  AttentionButtonText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  SectionTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "600",
    marginTop: 30,
    marginBottom: 12,
  },
  BreakdownCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  ProjectRow: {
    marginBottom: 14,
  },
  ProjectHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ProjectName: {
    color: Colors.text,
    fontSize: 14,
    flexShrink: 1,
    paddingRight: 12,
  },
  ProjectHours: {
    color: Colors.secondaryText,
    fontSize: 13,
    fontWeight: "600",
  },
  BarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceTrack,
    marginTop: 8,
    overflow: "hidden",
  },
  BarFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  // Width is animated by ProgressBar; the track keeps its overflow hidden.
  ActivityCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  ActivityMain: {
    flexShrink: 1,
    paddingRight: 12,
  },
  ActivityName: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  ActivityProject: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 4,
  },
  ActivityMeta: {
    alignItems: "flex-end",
  },
  ActivityHours: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  ActivityWhen: {
    color: Colors.secondaryText,
    fontSize: 11,
    marginTop: 4,
  },
});
