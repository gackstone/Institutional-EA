export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FAQItem[] = [
  {
    id: 'mt5-support',
    question: "How does ArcadeFX connect to MetaTrader 5?",
    answer:
      "ArcadeFX connects locally to your MetaTrader 5 desktop terminal through the official Python API. The companion bridge reads executed deals and reconstructs multi-order trades, partial closes, swaps, and commissions automatically."
  },
  {
    id: 'os-support',
    question: 'Which devices and operating systems are supported?',
    answer:
      "The ArcadeFX web app works on Windows, macOS, Linux, iOS, and Android. Because MetaTrader 5 runs on Windows, the local sync bridge runs on Windows or on a Windows VPS/virtual machine for Mac users."
  },
  {
    id: 'safety-security',
    question: "Is ArcadeFX safe, and does it access my broker password?",
    answer:
      "Yes. ArcadeFX uses a Zero-Password architecture and never asks for or stores your broker logins or master passwords. The local bridge reads deal history only and cannot place, modify, or cancel trades."
  },
  {
    id: 'pricing-demo',
    question: 'Can I test ArcadeFX before paying?',
    answer:
      "Yes. ArcadeFX includes an Instant Demo mode with simulated portfolio data so you can explore analytics, Risk Guardian, and AI Coach right away. Live sync plans are available monthly or annually."
  },
  {
    id: 'sync-mechanism',
    question: 'How does trade synchronization work?',
    answer:
      'When MT5 executes a trade, the local bridge sends signed deal data over encrypted HTTPS. Our 7-stage engine groups tickets by position ID to calculate weighted entries, holding time, slippage, fees, and R-multiples.'
  }
];

export function getFAQSchema(items: FAQItem[] = FAQ_ITEMS) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer
      }
    }))
  };
}
