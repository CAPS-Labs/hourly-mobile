import React, { useEffect, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "../constants/colors";

type CodeScannerProps = {
  visible: boolean;
  onClose: () => void;
  /** The raw QR payload. */
  onScanned: (data: string) => void;
};

/**
 * The camera half of C8: permission is asked for the moment scanning starts,
 * and a denial or missing camera falls back to typing the code instead of
 * dead-ending (C8.2). The QR is read inside the app, never through a link.
 */
export default function CodeScanner({ visible, onClose, onScanned }: CodeScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    if (!visible) {
      setScanned(false);
      return;
    }

    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }
  }, [permission, requestPermission, visible]);

  const handleScanned = ({ data }: { data: string }) => {
    if (scanned) {
      return;
    }

    setScanned(true);
    onScanned(data);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.Screen}>
        {permission?.granted ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={scanned ? undefined : handleScanned}
            />

            <View style={styles.Overlay}>
              <Text style={styles.OverlayTitle}>Scan your code</Text>
              <Text style={styles.OverlayBody}>
                Point the camera at the QR code your coordinator or administrator is showing.
              </Text>

              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Cancel QR code scanning"
                style={({ pressed }) => [
                  styles.Button,
                  styles.ButtonGhost,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={styles.ButtonGhostText}>Cancel</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.PermissionContent}>
            <Text style={styles.Title}>Camera access is off</Text>
            <Text style={styles.Body}>
              Hourly uses the camera only to read a code. You can turn it on in Settings, or enter
              the twelve characters from your code instead.
            </Text>

            {!!permission?.canAskAgain && (
              <Pressable
                onPress={requestPermission}
                accessibilityRole="button"
                accessibilityLabel="Allow camera access for QR code scanning"
                style={({ pressed }) => [
                  styles.Button,
                  styles.ButtonPrimary,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.ButtonText}>Allow camera</Text>
              </Pressable>
            )}

            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close scanner and enter the code manually"
              style={({ pressed }) => [
                styles.Button,
                styles.ButtonGhost,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={styles.ButtonGhostText}>Enter the code manually</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  Overlay: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 48,
    backgroundColor: "rgba(22, 22, 22, 0.92)",
    borderRadius: 20,
    padding: 20,
  },
  OverlayTitle: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  OverlayBody: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 18,
  },
  PermissionContent: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: Colors.background,
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  Body: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 24,
  },
  Button: {
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  ButtonPrimary: {
    backgroundColor: Colors.primary,
  },
  ButtonGhost: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  ButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  ButtonGhostText: {
    color: Colors.secondaryText,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
