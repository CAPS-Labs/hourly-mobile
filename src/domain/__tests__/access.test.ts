import {
  accessLabel,
  canManageProject,
  canRequestAccess,
  canSignUpInProject,
  canViewProject,
  isCoordinator,
  joinedProjects,
  joinableProjects,
  memberProjects,
  statusInProject,
  visibleProjects,
} from "../access";
import type { Project, ProjectMembership } from "../../types/models";

const project = (id: number, access: Project["access"]): Project => ({
  id,
  name: `Project ${id}`,
  description: "",
  access,
});

const membership = (projectId: number, overrides: Partial<ProjectMembership> = {}): ProjectMembership => ({
  projectId,
  userId: "u1",
  status: "approved",
  ...overrides,
});

const projects = [project(1, "open"), project(2, "request"), project(3, "invite")];

describe("access rules", () => {
  it("lets admins manage every project and coordinators manage their own", () => {
    expect(canManageProject(1, [], "admin")).toBe(true);
    expect(isCoordinator(1, [membership(1)])).toBe(false);
    expect(isCoordinator(1, [membership(1, { coordinator: true })])).toBe(true);
    expect(canManageProject(1, [membership(1, { coordinator: true })], "member")).toBe(true);
    expect(canManageProject(1, [membership(1, { status: "pending", coordinator: true })], "member")).toBe(false);
    expect(canManageProject(2, [membership(1, { coordinator: true })], "member")).toBe(false);
  });

  it("describes project access modes", () => {
    expect(accessLabel("open")).toBe("Everyone");
    expect(accessLabel("request")).toBe("Requests");
    expect(accessLabel("invite")).toBe("Invite only");
  });

  it("hides invite-only projects until approved, except from admins", () => {
    expect(canViewProject(projects[2], [], "member")).toBe(false);
    expect(canViewProject(projects[2], [membership(3, { status: "pending" })], "member")).toBe(false);
    expect(canViewProject(projects[2], [membership(3)], "member")).toBe(true);
    expect(canViewProject(projects[2], [], "admin")).toBe(true);
    expect(visibleProjects(projects, [], "member").map((row) => row.id)).toEqual([1, 2]);
    expect(visibleProjects(projects, [], "admin").map((row) => row.id)).toEqual([1, 2, 3]);
  });

  it("requires approval for restricted sign-ups and lets everyone into open projects", () => {
    expect(canSignUpInProject(projects[0], [], "member")).toBe(true);
    expect(canSignUpInProject(projects[1], [], "member")).toBe(false);
    expect(canSignUpInProject(projects[1], [membership(2)], "member")).toBe(true);
    expect(canSignUpInProject(projects[2], [], "admin")).toBe(true);
    expect(joinedProjects(projects, [membership(2)], "member").map((row) => row.id)).toEqual([
      1, 2,
    ]);
  });

  it("offers requests only for request projects without an approved membership", () => {
    expect(canRequestAccess(projects[1], [], "member")).toBe(true);
    expect(canRequestAccess(projects[1], [membership(2, { status: "denied" })], "member")).toBe(true);
    expect(canRequestAccess(projects[1], [membership(2)], "member")).toBe(false);
    expect(canRequestAccess(projects[2], [], "member")).toBe(false);
    expect(canRequestAccess(projects[1], [], "admin")).toBe(false);
    expect(joinableProjects(projects, [membership(2, { status: "pending" })], "member").map((row) => row.id)).toEqual([2]);
    expect(joinableProjects(projects, [], "admin")).toEqual([]);
  });

  it("reports membership status and the projects a member can log against", () => {
    expect(statusInProject(2, [membership(2, { status: "pending" })])).toBe("pending");
    expect(statusInProject(2, [])).toBeNull();
    expect(memberProjects(projects, [membership(2, { status: "pending" })]).map((row) => row.id)).toEqual([1]);
    expect(memberProjects(projects, [membership(2)]).map((row) => row.id)).toEqual([1, 2]);
  });
});
