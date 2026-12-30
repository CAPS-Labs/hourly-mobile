import AsyncStorage from "@react-native-async-storage/async-storage";

import { signUpRepository } from "../signUpRepository";
import type { Opportunity, Project, ShiftNotice } from "../../types/models";

const notice: ShiftNotice = {
  id: "notice-1",
  userId: "u1",
  opportunityId: 6,
  title: "Coffee Bar",
  message: "The shift moved.",
  createdAt: "2026-12-20T10:00:00.000Z",
};

const project: Project = {
  id: 9,
  name: "Garden",
  description: "Grow food",
  access: "open",
};

const opportunity: Opportunity = {
  id: 99,
  projectId: 9,
  title: "Planting",
  startsAt: "2026-12-30T10:00:00.000Z",
  endsAt: "2026-12-30T12:00:00.000Z",
  where: "Garden",
  spots: 4,
  signedUpIds: ["u1"],
};

describe("signUpRepository", () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it("saves and loads one account's notices without sharing them with another", async () => {
    await signUpRepository.save("u1", { notices: [notice] });

    await expect(signUpRepository.load("u1")).resolves.toMatchObject({ notices: [notice] });
    await expect(signUpRepository.load("u2")).resolves.toBeNull();
  });

  it("adds notices and keeps a repeated notice once", async () => {
    await signUpRepository.addNotices("u1", [notice]);
    await signUpRepository.addNotices("u1", [notice]);

    const loaded = await signUpRepository.load("u1");
    expect(loaded?.notices).toEqual([notice]);
  });

  it("backs up a corrupt inbox and returns null", async () => {
    jest.spyOn(Date, "now").mockReturnValue(500);
    await AsyncStorage.setItem("hourly.signUps.v1.u1", "{broken");

    await expect(signUpRepository.load("u1")).resolves.toBeNull();
    await expect(AsyncStorage.getItem("hourly.signUps.v1.u1.unreadable.500")).resolves.toBe(
      "{broken"
    );
  });

  it("moves the legacy device-wide calendar to the first account only", async () => {
    await AsyncStorage.setItem(
      "hourly.signUps.v1",
      JSON.stringify({
        notices: [notice],
        events: [opportunity],
        cancelledIds: [4],
        projects: [project],
      })
    );

    await expect(signUpRepository.load("u1")).resolves.toMatchObject({
      events: [opportunity],
      cancelledIds: [4],
      notices: [notice],
    });
    await expect(signUpRepository.load("u2")).resolves.toBeNull();
    await expect(signUpRepository.loadProjects()).resolves.toEqual([project]);
  });

  it("round-trips shared attendance, projects, and shift slices", async () => {
    await signUpRepository.saveAttendance({ "99": ["u1", "u2"] });
    await signUpRepository.saveProjects([project, { ...project, id: 0, access: "closed" as never }]);
    await signUpRepository.saveOrgShifts({ events: [opportunity], cancelledIds: [1] });
    await signUpRepository.saveProjectShifts(9, {
      events: [{ ...opportunity, id: 100 }],
      cancelledIds: [2],
    });

    await expect(signUpRepository.loadAttendance()).resolves.toEqual({ "99": ["u1", "u2"] });
    await expect(signUpRepository.loadProjects()).resolves.toEqual([project]);
    await expect(signUpRepository.loadOrgShifts()).resolves.toEqual({
      events: [opportunity],
      cancelledIds: [1],
    });
    await expect(signUpRepository.loadProjectShifts(9)).resolves.toEqual({
      events: [{ ...opportunity, id: 100 }],
      cancelledIds: [2],
    });
  });
});
