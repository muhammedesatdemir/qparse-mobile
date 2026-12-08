import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { unexpectedErrorMessage } from '../../../src/i18n/errorMessage';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../../../src/i18n/LocaleProvider';
import { useDialog } from '../../../src/components/AppDialog';
import { EditQuestionModal } from '../../../src/components/EditQuestionModal';
import { QuestionCard } from '../../../src/components/QuestionCard';
import { Screen } from '../../../src/components/Screen';
import { RepairProgressModal } from '../../../src/components/RepairProgressModal';
import { SmartRepairCard, hasRepairCard } from '../../../src/components/SmartRepairCard';
import { TopBar } from '../../../src/components/TopBar';
import { getDatabase, getDeckWithQuestions } from '../../../src/storage';
import type { Deck, StoredQuestion } from '../../../src/storage';
import { useSmartRepair } from '../../../src/repair/useSmartRepair';
import { space } from '../../../src/theme/tokens';

/** Read-only list of parsed questions with the detected answer, plus quick fixes. */
export default function ReviewQuestions() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const dialog = useDialog();
  const [data, setData] = useState<{ deck: Deck; questions: StoredQuestion[] } | null>(null);
  const [editing, setEditing] = useState<StoredQuestion | null>(null);

  const load = useCallback(async () => {
    setData(await getDeckWithQuestions(await getDatabase(), Number(id)));
  }, [id]);

  const repair = useSmartRepair(Number(id), load);

  useFocusEffect(
    useCallback(() => {
      load().catch((error: unknown) => dialog.error(t('loadFailed'), unexpectedErrorMessage(error, t)));
    }, [load, t, dialog]),
  );

  return (
    <Screen>
      <TopBar title={t('reviewQuestions')} subtitle={data?.deck.title} onBack={() => router.back()} />
      <FlatList
        data={data?.questions ?? []}
        keyExtractor={(question) => String(question.id)}
        contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, space.lg) }]}
        ListHeaderComponent={hasRepairCard(repair) ? <SmartRepairCard repair={repair} /> : undefined}
        renderItem={({ item }) => <QuestionCard question={item} selected={null} reveal onEdit={setEditing} />}
      />
      <EditQuestionModal question={editing} onClose={() => setEditing(null)} onSaved={() => void load()} />
      <RepairProgressModal stage={repair.stage} />
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { padding: space.lg, gap: space.lg } });
