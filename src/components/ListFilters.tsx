import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { Colors } from "../constants/colors";

export type FilterOption = {
  value: string;
  label: string;
};

type Props = {
  query: string;
  onChangeQuery: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  options: FilterOption[];
  selected: string;
  onSelect: (value: string) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Compact search box plus a wrapping row of filter chips, shared by the list
 * screens. It only presents the controls; each screen owns its filter logic.
 */
export default function ListFilters({
  query,
  onChangeQuery,
  placeholder,
  accessibilityLabel,
  options,
  selected,
  onSelect,
  style,
}: Props) {
  return (
    <View style={style}>
      <TextInput
        value={query}
        onChangeText={onChangeQuery}
        placeholder={placeholder}
        placeholderTextColor="#777"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={accessibilityLabel}
        style={styles.SearchInput}
      />

      <View style={styles.Chips}>
        {options.map((option) => {
          const active = option.value === selected;

          return (
            <Pressable
              key={option.value}
              onPress={() => onSelect(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Filter: ${option.label}`}
              style={({ pressed }) => [
                styles.Chip,
                active && styles.ChipActive,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={[styles.ChipText, active && styles.ChipTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  SearchInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    marginBottom: 10,
  },
  Chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  Chip: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: "rgba(255, 255, 255, 0.03)",
  },
  ChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  ChipText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  ChipTextActive: {
    color: Colors.text,
  },
});
