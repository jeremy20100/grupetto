import { Modal, Pressable, Text, View } from 'react-native';
import { t } from '../i18n';
import { Button } from './ui';
import { BORDER, C, F, SHADOW } from '../theme';

// Pop-up de confirmation aux couleurs de Grupetto (remplace l'Alert système)
export function Confirm({ visible, title, message, confirmLabel = t('Confirmer'), cancelLabel = t('Annuler'), danger, altLabel, onAlt, onConfirm, onCancel }: {
  visible: boolean; title: string; message?: string; confirmLabel?: string; cancelLabel?: string | null; danger?: boolean; altLabel?: string; onAlt?: () => void;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <Pressable onPress={onCancel} style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 28 }}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 440, alignSelf: 'center' }}>
          <View style={{ marginRight: SHADOW, marginBottom: SHADOW }}>
            <View style={{ position: 'absolute', top: SHADOW, left: SHADOW, right: -SHADOW, bottom: -SHADOW, backgroundColor: C.ink, borderRadius: 20 }} />
            <View style={{ backgroundColor: C.bg, borderRadius: 20, borderWidth: BORDER, borderColor: C.ink, padding: 20 }}>
              <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink, lineHeight: 26 }}>{title}</Text>
              {!!message && <Text style={{ fontFamily: F.medium, fontSize: 15, color: '#444', marginTop: 8, lineHeight: 21 }}>{message}</Text>}
              <View style={{ marginTop: 18, gap: 10 }}>
                <Button label={confirmLabel} onPress={onConfirm} bg={danger ? C.error : C.brand} />
                {!!altLabel && onAlt && <Button label={altLabel} onPress={onAlt} bg={C.card} />}
                {cancelLabel && (
                  <Pressable onPress={onCancel} style={{ height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
                    <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink, textDecorationLine: 'underline' }}>{cancelLabel}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
