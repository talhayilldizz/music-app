import { authPalette as palette } from "../../lib/authPalette";
import { useImperativeHandle, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type TextStyle,
} from "react-native";

export const authColors = {
  background: palette.charcoal,
  field: palette.surface,
  fieldBorder: palette.border,
  text: palette.text,
  muted: palette.muted,
  accent: palette.accent,
  error: palette.error,
  gold: palette.peach,
} as const;

type IconName = ComponentProps<typeof Ionicons>["name"];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={ui.shell}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <LinearGradient colors={["#243450", palette.charcoal, "#172339"]} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={ui.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={ui.inner}>{children}</View>
        </ScrollView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}


export function AuthField({
  label,
  icon,
  accessory,
  helper,
  inputRef,
  onFocus,
  onBlur,
  ...inputProps
}: TextInputProps & {
  label: string;
  icon: IconName;
  accessory?: ReactNode;
  helper?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const [isFocused, setIsFocused] = useState(false);
  const fieldRef = useRef<ComponentRef<typeof TextInput>>(null);
  useImperativeHandle(inputRef, () => fieldRef.current!);

  return (
    <View style={[ui.fieldGroup, !label && { marginTop: 9 }]}>
      {label ? <Text style={ui.fieldLabel}>{label}</Text> : null}

      <Pressable
        accessible={false}
        focusable={false}
        tabIndex={-1}
        disabled={inputProps.editable === false}
        onPress={() => fieldRef.current?.focus()}
        style={[ui.fieldBox, isFocused && ui.fieldBoxFocused]}
      >
        <Ionicons
          name={icon}
          size={20}
          color={isFocused ? authColors.accent : palette.subtle}
        />

        <TextInput
          {...inputProps}
          ref={fieldRef}
          style={[
            ui.fieldInput,
            Platform.OS === "web" && ui.webInput,
          ]}
          placeholderTextColor={palette.subtle}
          autoCorrect={false}
          underlineColorAndroid="transparent"
          selectionColor={authColors.accent}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
        />

        {accessory}
      </Pressable>

      {helper ? <Text style={ui.helper}>{helper}</Text> : null}
    </View>
  );
}


export function PasswordToggle({
  visible,
  onToggle,
  disabled,
}: {
  visible: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={visible ? "Şifreyi gizle" : "Şifreyi göster"}
      hitSlop={8}
      style={ui.eye}
    >
      <Ionicons
        name={visible ? "eye-off-outline" : "eye-outline"}
        size={22}
        color={palette.muted}
      />
    </Pressable>
  );
}

export function AuthButton({
  title,
  onPress,
  loading,
  disabled,
  variant: _variant = "login",
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "login" | "register";
}) {
  const blocked = Boolean(loading || disabled);
  return (
    <Pressable
      onPress={onPress}
      disabled={blocked}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: blocked, busy: Boolean(loading) }}
      style={({ pressed }) => [
        ui.buttonWrapper,

        pressed && !blocked && { opacity: 0.9 },
        blocked && { opacity: 0.65 },
      ]}
    >
      <LinearGradient colors={[palette.peach, palette.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ui.buttonGradient}>
        {loading ? (
          <ActivityIndicator color="#201B14" />
        ) : (
          <View style={ui.buttonTextRow}>
            <Text style={ui.buttonText}>{title}</Text>
            <Ionicons name="arrow-forward" size={20} color="#201B14" />
          </View>
        )}
      </LinearGradient>
    </Pressable>
  );
}

export function AuthError({ message }: { message: string | null }) {
  return message ? (
    <Text style={ui.error} accessibilityRole="alert">
      {message}
    </Text>
  ) : null;
}

export function AuthSwitch({
  text,
  link,
  onPress,
  disabled,
}: {
  text: string;
  link: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={ui.switchRow}>
      <Text style={ui.switchText}>{text} </Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={link}
      >
        <Text style={ui.switchLink}>{link}</Text>
      </Pressable>
    </View>
  );
}

export const ui = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: authColors.background,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 36,
  },
  inner: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  fieldGroup: {
    marginTop: 20,
  },
  fieldLabel: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 10,
  },
  fieldBox: {
    minHeight: 58,
    paddingHorizontal: 17,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: authColors.field,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: authColors.fieldBorder,
  },
  fieldBoxFocused: {
    borderColor: palette.accent,
    shadowColor: palette.accent,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  fieldInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    fontSize: 15,
    paddingVertical: 12,
    color: authColors.text,
  },
  webInput: {
    outlineStyle: "none",
  } as unknown as TextStyle,
  helper: {
    color: palette.subtle,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 7,
  },
  eye: {
    padding: 8,
  },
  error: {
    color: authColors.error,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 14,
  },
  buttonWrapper: {
    marginTop: 26,
    borderRadius: 12,
  },
  buttonGradient: {
    backgroundColor: palette.accent,
    minHeight: 58,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonTextRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  buttonText: {
    color: "#201B14",
    fontSize: 17,
    fontWeight: "800",
  },
  switchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 29,
  },
  switchText: {
    color: authColors.muted,
    fontSize: 14,
  },
  switchLink: {
    color: authColors.accent,
    fontWeight: "700",
    fontSize: 14,

  },
});
