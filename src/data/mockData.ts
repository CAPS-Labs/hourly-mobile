import {
  Project,
  ProjectMembership,
  Member,
  Organization,
  Opportunity,
  HourEntry,
} from "../types/models";

// The organization the whole app is oriented around.
export const CURRENT_ORGANIZATION: Organization = {
  id: 1,
  name: "The Oaks Ambassadors",
  slogan: "Lending a hand to those in need since 2025.",
};

// Groupings of service opportunities. Members open a project to see the
// opportunities inside it.
export const PROJECTS: Project[] = [
  {
    id: 1,
    name: "Coffee Bar",
    description: "Morning coffee and pastry service at community events.",
    access: "open",
  },
  {
    id: 2,
    name: "Concessions",
    description: "Run the concession stand during home games.",
    access: "open",
  },
  {
    id: 3,
    name: "Sports Events",
    description: "Set up, staff, and tear down athletic events.",
    access: "request",
  },
  {
    id: 4,
    name: "Community Service",
    description: "Cleanups and outreach projects around town.",
    access: "request",
  },
  {
    id: 5,
    name: "Publications",
    description: "Yearbook and newspaper photo and production work.",
    access: "invite",
  },
];

export const OPPORTUNITIES: Opportunity[] = [
  {
    id: 1,
    projectId: 2,
    title: "Concession Stand",
    when: "Fri, Oct 30 · 5:00 – 9:00 PM",
    where: "Home Stadium · Concession A",
    spots: 4,
  },
  {
    id: 2,
    projectId: 1,
    title: "Coffee Bar",
    when: "Sat, Oct 31 · 7:00 – 10:00 AM",
    where: "Community Center Lobby",
    spots: 2,
  },
  {
    id: 3,
    projectId: 4,
    title: "Park Cleanup",
    when: "Sun, Nov 1 · 9:00 AM – 12:00 PM",
    where: "Riverside Park · North Entrance",
    spots: 8,
  },
  {
    id: 4,
    projectId: 3,
    title: "Event Setup & Teardown",
    when: "Wed, Nov 4 · 3:30 – 7:30 PM",
    where: "Gymnasium",
    spots: 3,
  },
  {
    id: 5,
    projectId: 5,
    title: "Yearbook Photos",
    when: "Thu, Nov 5 · 4:00 – 6:00 PM",
    where: "Media Room",
    spots: 1,
  },
  {
    id: 6,
    projectId: 1,
    title: "Coffee Bar · Weekend Shift",
    when: "Sat, Nov 7 · 7:00 – 10:00 AM",
    where: "Community Center Lobby",
    spots: 3,
  },
  {
    id: 7,
    projectId: 3,
    title: "Basketball Game Staffing",
    when: "Tue, Nov 10 · 5:30 – 8:30 PM",
    where: "Main Gym · East Doors",
    spots: 5,
  },
];

// Member ids are four-digit numbers, the way the server will issue them.
// The signed-in member. Project memberships are keyed by this id.
export const CURRENT_USER_ID = "0001";

export const MEMBERS: Member[] = [
  { id: CURRENT_USER_ID, name: "Peter Schmidt", role: "admin" },
  { id: "0002", name: "Cade Palmer", role: "member" },
  { id: "0003", name: "Colin Alvis", role: "member" },
  { id: "0004", name: "Justice Pepper", role: "member" },
];

// Seed state. For the current member: Coffee Bar and Concessions are open and
// need no membership, Community Service has approved them, Sports Events has
// not (so they can request access), and Publications is invite-only with no
// invitation, which hides it from them entirely.
//
// The other members exist so an admin has something to act on: Cade is waiting
// on Sports Events, and Colin already runs Publications. Justice runs Sports
// Events without being an admin, which is the case the coordinator-only rules
// exist for; Cade's request to that project is theirs to answer.
export const PROJECT_MEMBERSHIPS: ProjectMembership[] = [
  { projectId: 4, userId: CURRENT_USER_ID, status: "approved" },
  { projectId: 3, userId: "0002", status: "pending" },
  { projectId: 3, userId: "0004", status: "approved", coordinator: true },
  { projectId: 5, userId: "0003", status: "approved", coordinator: true },
];

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

/**
 * Hours already logged by the seeded roster, spread over the last three weeks
 * so the roster, the project leaderboard and the activity feed have something
 * to show before anyone submits anything. `userId` names the member; the
 * organization's totals are the sum of these.
 */
export const SEED_HOURS: HourEntry[] = [
  { id: 1, userId: "0004", hours: 4, projectId: 2, projectName: "", notes: "Friday night concessions", createdAt: daysAgo(1) },
  { id: 2, userId: "0002", hours: 5, projectId: 3, projectName: "", notes: "Basketball staffing", createdAt: daysAgo(1) },
  { id: 3, userId: "0001", hours: 3, projectId: 1, projectName: "", notes: "Saturday coffee bar", createdAt: daysAgo(2) },
  { id: 4, userId: "0002", hours: 2, projectId: 1, projectName: "", notes: "", createdAt: daysAgo(2) },
  { id: 5, userId: "0003", hours: 2, projectId: 5, projectName: "", notes: "Yearbook photos", createdAt: daysAgo(3) },
  { id: 6, userId: "0003", hours: 4, projectId: 4, projectName: "", notes: "Outreach table", createdAt: daysAgo(4) },
  { id: 7, userId: "0002", hours: 3, projectId: 2, projectName: "", notes: "", createdAt: daysAgo(5) },
  { id: 8, userId: "0004", hours: 3, projectId: 1, projectName: "", notes: "Weekend shift", createdAt: daysAgo(6) },
  { id: 9, userId: "0002", hours: 6, projectId: null, projectName: "Riverside shelter dinner", notes: "Set up with the shelter, never posted as a project", createdAt: daysAgo(7) },
  { id: 10, userId: "0003", hours: 6, projectId: 4, projectName: "", notes: "Park cleanup", createdAt: daysAgo(8) },
  { id: 11, userId: "0001", hours: 4, projectId: 2, projectName: "", notes: "", createdAt: daysAgo(9) },
  { id: 12, userId: "0002", hours: 4, projectId: 3, projectName: "", notes: "Setup and teardown", createdAt: daysAgo(12) },
  { id: 13, userId: "0004", hours: 5, projectId: 3, projectName: "", notes: "", createdAt: daysAgo(14) },
  { id: 14, userId: "0001", hours: 2.5, projectId: 4, projectName: "", notes: "Cleanup morning", createdAt: daysAgo(16) },
  { id: 15, userId: "0003", hours: 3.5, projectId: 1, projectName: "", notes: "", createdAt: daysAgo(18) },
  { id: 16, userId: "0004", hours: 2, projectId: 4, projectName: "", notes: "", createdAt: daysAgo(21) },
];
