import type { OptionLabel, ParsedExam, ParsedQuestion } from '../core/parser/types';
import type { Locale } from '../i18n';

interface Item {
  text: string;
  options: [string, string, string, string, string];
  answer: OptionLabel;
  explanation?: string;
}

// Original, generic general-knowledge and logic questions. Not taken from any real exam.
const items: Record<Locale, Item[]> = {
  en: [
    { text: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury', 'Saturn'], answer: 'B' },
    {
      text: 'What is the next number in the series 2, 4, 8, 16, ...?',
      options: ['18', '24', '32', '30', '20'],
      answer: 'C',
      explanation: 'Each number is double the previous one, so 16 × 2 = 32.',
    },
    { text: 'How many sides does a hexagon have?', options: ['5', '6', '7', '8', '9'], answer: 'B' },
    {
      text: 'All birds have feathers. A sparrow is a bird. Which conclusion must be true?',
      options: ['A sparrow has feathers.', 'A sparrow can swim.', 'Every feathered animal is a sparrow.', 'Sparrows are the only birds.', 'A sparrow cannot fly.'],
      answer: 'A',
      explanation: 'The conclusion follows directly from the two statements. The other options add facts that were never given.',
    },
    { text: 'Which is the largest ocean on Earth?', options: ['Atlantic', 'Indian', 'Arctic', 'Pacific', 'Southern'], answer: 'D' },
  ],
  tr: [
    { text: 'Hangi gezegen "Kızıl Gezegen" olarak bilinir?', options: ['Venüs', 'Mars', 'Jüpiter', 'Merkür', 'Satürn'], answer: 'B' },
    {
      text: '2, 4, 8, 16, ... serisinde sıradaki sayı kaçtır?',
      options: ['18', '24', '32', '30', '20'],
      answer: 'C',
      explanation: 'Her sayı bir öncekinin iki katıdır; yani 16 × 2 = 32.',
    },
    { text: 'Bir altıgenin kaç kenarı vardır?', options: ['5', '6', '7', '8', '9'], answer: 'B' },
    {
      text: 'Bütün kuşların tüyü vardır. Serçe bir kuştur. Hangi sonuç kesinlikle doğrudur?',
      options: ['Serçenin tüyü vardır.', 'Serçe yüzebilir.', 'Tüyü olan her hayvan serçedir.', 'Yalnızca serçeler kuştur.', 'Serçe uçamaz.'],
      answer: 'A',
      explanation: 'Sonuç, verilen iki ifadeden doğrudan çıkar. Diğer seçenekler hiç verilmemiş bilgiler ekler.',
    },
    { text: 'Dünya\'nın en büyük okyanusu hangisidir?', options: ['Atlas', 'Hint', 'Arktik', 'Pasifik', 'Güney'], answer: 'D' },
  ],
};

const titles: Record<Locale, string> = { en: 'Sample Test', tr: 'Örnek Test' };
const labels: OptionLabel[] = ['A', 'B', 'C', 'D', 'E'];

/** A 5-question synthetic exam in the given language, ready for `saveParsedExam`. */
export function sampleExam(locale: Locale): ParsedExam {
  const questions = items[locale].map(
    (item, index): ParsedQuestion => ({
      number: index + 1,
      text: item.text,
      options: item.options.map((text, i) => ({ label: labels[i] ?? 'A', text })),
      correctOption: item.answer,
      explanation: item.explanation ?? null,
      isUpdated: false,
      isCancelled: false,
      warnings: [],
    }),
  );
  return {
    title: titles[locale],
    questions,
    metadata: { pageCount: 1, questionCount: questions.length, hasAnswerKey: true },
    warnings: [],
  };
}
