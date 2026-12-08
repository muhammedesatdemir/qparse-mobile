import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { unexpectedErrorMessage } from '../../../src/i18n/errorMessage';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../../../src/i18n/LocaleProvider';
import { useDialog } from '../../../src/components/AppDialog';
import { EditQuestionModal } from '../../../src/components/EditQuestionModal';
import { QuestionCard } from '../../../src/components/QuestionCard';
import { Screen } from '../../../src/components/Screen';
import { RepairFlowHost } from '../../../src/components/RepairFlowHost';
import { RepairDoneStrip, RepairStrip } from '../../../src/components/RepairStrip';
import { TopBar } from '../../../src/components/TopBar';
import { getDatabase, getDeckWithQuestions } from '../../../src/storage';
import type { Deck, StoredQuestion } from '../../../src/storage';
import { useDeckRepair } from '../../../src/repair/useDeckRepair';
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

  const repair = useDeckRepair(Number(id), load);
  const { turnsUsed, canRevert, scope } = repair.status;
  const header =
    turnsUsed > 0 ? (
      <View style={styles.repairHeader}>
        <RepairDoneStrip canRevert={canRevert} onRevert={repair.revert} />
        {repair.start && scope ? <RepairStrip text={t('repairContinueStrip', { remaining: scope.questionPages.length + scope.nextPages })} onPress={repair.start} /> : null}
      </View>
    ) : repair.start ? (
      <RepairStrip text={t('repairStrip')} onPress={repair.start} />
    ) : undefined;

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
        ListHeaderComponent={header}
        renderItem={({ item }) => <QuestionCard question={item} selected={null} reveal onEdit={setEditing} />}
      />
      <EditQuestionModal question={editing} onClose={() => setEditing(null)} onSaved={() => void load()} onRepair={repair.start} repairContinues={turnsUsed > 0} />
      <RepairFlowHost flow={repair.flow} />
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { padding: space.lg, gap: space.lg }, repairHeader: { gap: space.sm } });
