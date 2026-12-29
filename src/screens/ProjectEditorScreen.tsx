import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import GlowInput from "../components/GlowInput";
import SquishyPressable from "../components/SquishyPressable";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import KeyboardDismissBar from "../components/KeyboardDismissBar";
import { useToast } from "../components/Toast";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { draftRepository } from "../data/draftRepository";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import useUnsavedChangesGuard from "../hooks/useUnsavedChangesGuard";
import { canManageProject, isAdmin } from "../domain/access";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";
import { ProjectAccess } from "../types/models";
import { hapticTick } from "../utils/haptics";

type Props = NativeStackScreenProps<ProjectsStackParamList, "ProjectEditor">;

type ProjectDraft = {
  name: string;
  description: string;
  access: ProjectAccess;
};

/** Reads a saved draft, ignoring anything that is not a complete project form. */
function parseProjectDraft(value: unknown): ProjectDraft | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as Partial<ProjectDraft>;

  if (
    typeof draft.name !== "string" ||
    typeof draft.description !== "string" ||
    (draft.access !== "open" && draft.access !== "request" && draft.access !== "invite") ||
    draft.name.length > 200 ||
    draft.description.length > 4000
  ) {
    return null;
  }

  return { name: draft.name, description: draft.description, access: draft.access };
}

const ACCESS_OPTIONS: { value: ProjectAccess; label: string; detail: string }[] = [
  {
    value: "open",
    label: "Everyone",
    detail: "Any member can see this project and sign up.",
  },
  {
    value: "request",
    label: "Request to join",
    detail: "Members can see it and ask; you approve each person.",
  },
  {
    value: "invite",
    label: "Invite only",
    detail: "Only people you add can see it.",
  },
];

/**
 * Creates or edits a project. Admins set the name, description and access mode;
 * saving either writes a new project or updates the existing one, then returns
 * to the previous screen.
 */
export default function ProjectEditorScreen({ navigation, route }: Props) {
  const {
    projects,
    createProject,
    updateProject,
    viewerId,
    viewerRole,
    membershipsFor,
    projectMemberships,
  } = useAppState();
  const { showToast } = useToast();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const projectId = route.params?.projectId;
  const project = projects.find((entry) => entry.id === projectId);
  const baseName = project ? project.name : "";
  const baseDescription = project ? project.description : "";
  const baseAccess: ProjectAccess = project ? project.access : "open";

  const [name, setName] = useState(baseName);
  const [description, setDescription] = useState(baseDescription);
  const [access, setAccess] = useState<ProjectAccess>(baseAccess);

  const draftKey = `project:${viewerId}:${projectId ?? "new"}`;

  useEffect(() => {
    let cancelled = false;

    draftRepository
      .load(draftKey, parseProjectDraft)
      .then((draft) => {
        if (cancelled || !draft) {
          return;
        }

        setName(draft.name);
        setDescription(draft.description);
        setAccess(draft.access);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  const dirty =
    name !== baseName || description !== baseDescription || access !== baseAccess;

  const { allowLeave, guard } = useUnsavedChangesGuard({
    dirty,
    title: "Unsaved project changes",
    message:
      "This project has changes that are not saved yet. Save a draft to keep them for later, discard them, or stay.",
    onSaveDraft: async () => {
      await draftRepository.save(draftKey, { name, description, access });
      return null;
    },
    onDiscard: () => draftRepository.clear(draftKey),
  });

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Return to projects"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Projects</Text>
    </Pressable>
  );

  const canEdit =
    projectId === undefined
      ? isAdmin(viewerRole)
      : canManageProject(projectId, projectMemberships, viewerRole);

  if (!canEdit) {
    return (
      <MessageScreen
        title="Admins only"
        message={
          projectId === undefined
            ? "Only organization admins can create projects."
            : "Only organization admins, or the coordinator of this project, can change it."
        }
        back={back}
      />
    );
  }

  if (projectId !== undefined && !project) {
    return (
      <MessageScreen
        title="Project unavailable"
        message="This project no longer exists."
        back={back}
      />
    );
  }

  const approvedCount = project
    ? membershipsFor(project.id).filter((entry) => entry.status === "approved").length
    : 0;

  const trimmedName = name.trim();
  const canSave = trimmedName.length > 0;

  const save = () => {
    if (!canSave) {
      return;
    }

    const input = { name: trimmedName, description: description.trim(), access };

    if (project) {
      updateProject(project.id, input);
      showToast("Project updated");
    } else {
      createProject(input);
      showToast("Project created");
    }

    void draftRepository.clear(draftKey).catch(() => undefined);
    allowLeave(() => navigation.goBack());
  };

  return (
    <KeyboardAvoidingView
      style={styles.Screen}
      behavior="padding"
      keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
    >
      <TopFadeScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {back}

        <Text style={styles.Title}>{project ? "Edit project" : "New project"}</Text>
        <Text style={styles.Subtitle}>
          {project
            ? "Rename the project and change who can see it."
            : "Name the project and choose who can see it. Opportunities and members come next."}
        </Text>

        <Text style={styles.FieldLabel}>Name</Text>
        <GlowInput
          value={name}
          onChangeText={setName}
          onFocus={handleInputFocus}
          placeholder="e.g. Sports Events"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          autoCorrect={false}
          style={styles.FieldInput}
        />

        <Text style={styles.FieldLabel}>Description</Text>
        <GlowInput
          value={description}
          onChangeText={setDescription}
          onFocus={handleInputFocus}
          placeholder="What members do in this project"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          multiline
          style={[styles.FieldInput, styles.DescriptionInput]}
        />

        <Text style={styles.FieldLabel}>Who can see this project?</Text>

        {ACCESS_OPTIONS.map((option) => {
          const selected = option.value === access;

          return (
            <SquishyPressable
              key={option.value}
              onPress={() => {
                if (!selected) {
                  void hapticTick();
                  setAccess(option.value);
                }
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Set project access to ${option.label}`}
              style={[styles.AccessOption, selected && styles.AccessOptionSelected]}
              pressedScale={0.98}
            >
              <View style={styles.AccessOptionHeader}>
                <Text style={[styles.AccessOptionLabel, selected && styles.AccessOptionLabelOn]}>
                  {option.label}
                </Text>
                {selected && <Text style={styles.AccessCheck}>✓</Text>}
              </View>
              <Text style={styles.AccessOptionDetail}>{option.detail}</Text>
            </SquishyPressable>
          );
        })}

        {project ? (
          <View style={styles.ModeCard}>
            <Text style={styles.ModeCardTitle}>
              {access === "open" ? "Everyone has access" : `${approvedCount} with access`}
            </Text>

            <Text style={styles.ModeCardBody}>
              {access === "open"
                ? `Every member can see ${project.name} and sign up, so there is nobody to approve.`
                : access === "request"
                ? `Members can ask to join. Requests land in the Requests inbox and you approve each person. ${
                    approvedCount === 0
                      ? "Nobody has been approved yet."
                      : `${approvedCount} ${approvedCount === 1 ? "person has" : "people have"} access.`
                  }`
                : approvedCount === 0
                ? "Nobody has access yet. Invite the people who should see this project, or it stays invisible to every member."
                : `Only ${
                    approvedCount === 1 ? "the one person" : `these ${approvedCount} people`
                  } you added can see this project.`}
            </Text>

            <SquishyPressable
              onPress={() => navigation.navigate("ProjectMembers", { projectId: project.id })}
              accessibilityRole="button"
              accessibilityLabel={`Open member management for ${project.name}`}
              style={styles.ManageButton}
            >
              <Text style={styles.ManageButtonText}>Manage members</Text>
            </SquishyPressable>
          </View>
        ) : (
          access !== "open" && (
            <Text style={styles.Hint}>
              You can add members once the project is saved — until then there is nobody to invite
              or approve.
            </Text>
          )
        )}

        <SquishyPressable
          disabled={!canSave}
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel={project ? `Save changes to ${project.name}` : "Create this project"}
          style={[styles.SaveButton, !canSave && styles.SaveButtonDisabled]}
        >
          <Text style={styles.SaveButtonText}>
            {project ? "Save changes" : "Create project"}
          </Text>
        </SquishyPressable>

        {!canSave && <Text style={styles.Hint}>Give the project a name to save it.</Text>}
      </TopFadeScrollView>
      <KeyboardDismissBar />
      {guard}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 48,
  },
  BackRow: {
    alignSelf: "flex-start",
    marginBottom: 18,
  },
  BackText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 22,
  },
  FieldLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  FieldInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderFaint,
    marginBottom: 20,
  },
  DescriptionInput: {
    minHeight: 84,
    textAlignVertical: "top",
  },
  AccessOption: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderFaint,
    padding: 14,
    marginBottom: 10,
  },
  AccessOptionSelected: {
    borderColor: Colors.primary,
  },
  AccessOptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  AccessOptionLabel: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  AccessOptionLabelOn: {
    color: Colors.successBright,
  },
  AccessOptionDetail: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  AccessCheck: {
    color: Colors.successBright,
    fontSize: 15,
    fontWeight: "700",
  },
  ModeCard: {
    backgroundColor: Colors.surfaceFaint,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: 16,
    marginTop: 14,
  },
  ModeCardTitle: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ModeCardBody: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  ManageButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  ManageButtonText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  Hint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  SaveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 28,
  },
  SaveButtonDisabled: {
    opacity: 0.4,
  },
  SaveButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
