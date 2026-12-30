import {
  bumpMembershipRevision,
  isMembershipRevisionCurrent,
  type MembershipRevisions,
} from "../membershipRevisions";

describe("membershipRevisions", () => {
  it("raises one membership revision at a time", () => {
    const revisions: MembershipRevisions = {};

    expect(bumpMembershipRevision(revisions, 1, "u1")).toBe(1);
    expect(bumpMembershipRevision(revisions, 1, "u2")).toBe(1);
    expect(bumpMembershipRevision(revisions, 1, "u1")).toBe(2);
    expect(revisions["1:u1"]).toBe(2);
  });

  it("accepts only the latest revision for one membership", () => {
    const revisions: MembershipRevisions = {};
    const first = bumpMembershipRevision(revisions, 2, "u1");
    bumpMembershipRevision(revisions, 2, "u1");

    expect(isMembershipRevisionCurrent(revisions, 2, "u1", first)).toBe(false);
    expect(isMembershipRevisionCurrent(revisions, 2, "u1", 2)).toBe(true);
    expect(isMembershipRevisionCurrent(revisions, 2, "u2", 2)).toBe(false);
  });
});
