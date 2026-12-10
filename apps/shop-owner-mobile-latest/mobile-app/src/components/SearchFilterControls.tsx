import React, { useRef } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

export type MobileActiveFilter = {
  key: string;
  label: string;
  accessibilityLabel?: string;
  onRemove: () => void;
};

type SearchInputProps = {
  value: string;
  onChangeText: (value: string) => void;
  onClear: () => void;
  placeholder: string;
  clearAccessibilityLabel?: string;
  containerStyle: any;
  iconStyle: any;
  inputStyle: any;
};

export function SearchInputWithClear({
  value,
  onChangeText,
  onClear,
  placeholder,
  clearAccessibilityLabel = 'Clear search',
  containerStyle,
  iconStyle,
  inputStyle,
}: SearchInputProps) {
  const inputRef = useRef<any>(null);

  const handleClear = () => {
    onClear();
    inputRef.current?.focus?.();
  };

  return (
    <View style={containerStyle}>
      <Text style={iconStyle}>⌕</Text>
      <TextInput
        ref={inputRef}
        style={inputStyle}
        placeholder={placeholder}
        placeholderTextColor="#8A9AA5"
        value={value}
        onChangeText={onChangeText}
      />
      {value.length > 0 && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={clearAccessibilityLabel}
          onPress={handleClear}
          style={{
            paddingHorizontal: 8,
            paddingVertical: 4,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#475569' }}>✕</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

type ActiveFilterChipsProps = {
  filters: MobileActiveFilter[];
  resetLabel: string;
  onResetAll?: () => void;
};

export function ActiveFilterChips({
  filters,
  resetLabel,
  onResetAll,
}: ActiveFilterChipsProps) {
  if (filters.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginBottom: 10 }}
      contentContainerStyle={{ gap: 8, alignItems: 'center', paddingVertical: 2 }}
    >
      {filters.map(item => (
        <TouchableOpacity
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.accessibilityLabel || `Remove ${item.label}`}
          onPress={item.onRemove}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: '#EBF6F7',
            borderColor: '#078C96',
            borderWidth: 1,
            borderRadius: 16,
            paddingHorizontal: 10,
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '600', color: '#063B60' }}>
            {item.label} ✕
          </Text>
        </TouchableOpacity>
      ))}
      {onResetAll && filters.length > 1 && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={resetLabel}
          onPress={onResetAll}
          style={{
            backgroundColor: '#F1F5F9',
            borderColor: '#CBD5E1',
            borderWidth: 1,
            borderRadius: 16,
            paddingHorizontal: 12,
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A' }}>
            {resetLabel}
          </Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

type EmptyResultsProps = {
  message: string;
  messageStyle: any;
  clearSearchLabel?: string;
  resetFiltersLabel?: string;
  onClearSearch?: () => void;
  onResetFilters?: () => void;
};

export function EmptyResultsReset({
  message,
  messageStyle,
  clearSearchLabel,
  resetFiltersLabel,
  onClearSearch,
  onResetFilters,
}: EmptyResultsProps) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 16, gap: 10 }}>
      <Text style={messageStyle}>{message}</Text>
      {(onClearSearch || onResetFilters) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {onClearSearch && clearSearchLabel && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={clearSearchLabel}
              onPress={onClearSearch}
              style={{
                backgroundColor: '#078C96',
                borderRadius: 10,
                paddingHorizontal: 14,
                paddingVertical: 8,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                {clearSearchLabel}
              </Text>
            </TouchableOpacity>
          )}
          {onResetFilters && resetFiltersLabel && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={resetFiltersLabel}
              onPress={onResetFilters}
              style={{
                backgroundColor: '#EBF6F7',
                borderColor: '#078C96',
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 14,
                paddingVertical: 8,
              }}
            >
              <Text style={{ color: '#063B60', fontWeight: '700', fontSize: 13 }}>
                {resetFiltersLabel}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}
