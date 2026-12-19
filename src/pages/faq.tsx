import { useState } from 'react';
import UsageTab from '../components/faq/UsageTab';
import RightsTab from '../components/faq/RightsTab';
import FaqTab from '../components/faq/FaqTab';
import TerminationCodesTab from '../components/faq/TerminationCodesTab';
import { usePageTitle } from '../hooks/usePageTitle';

export default function FAQ() {
    usePageTitle('İşçi Rehberi & S.S.S');
    const [activeTab, setActiveTab] = useState<'usage' | 'rights' | 'codes' | 'faq'>('usage');

    return (
        <div className="flex flex-col items-center animate-fade-in w-full pb-10">

            <div className="w-full max-w-4xl mb-6 px-2 text-center sm:text-left">
                <h2 className="text-3xl font-bold text-base-content">Bilgi & Haklar Rehberi</h2>
                <p className="text-base-content/60 mt-1">Sistemin kullanımı ve İş Kanunu'ndaki temel haklarınız.</p>
            </div>

            <div className="w-full max-w-4xl px-2 mb-6">
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap bg-[#16191d] p-1.5 rounded-xl border border-base-300 gap-1.5">
                    <button type="button" className={`px-3 sm:px-4 py-2.5 rounded-lg text-sm transition-all text-center whitespace-nowrap ${activeTab === 'usage' ? 'bg-indigo-600 text-white font-bold shadow-md' : 'text-base-content/60 font-medium hover:text-white hover:bg-white/5'}`} onClick={() => setActiveTab('usage')}>Sistem Kullanımı</button>
                    <button type="button" className={`px-3 sm:px-4 py-2.5 rounded-lg text-sm transition-all text-center whitespace-nowrap ${activeTab === 'rights' ? 'bg-indigo-600 text-white font-bold shadow-md' : 'text-base-content/60 font-medium hover:text-white hover:bg-white/5'}`} onClick={() => setActiveTab('rights')}>İşçi Hakları (Yasal)</button>
                    <button type="button" className={`px-3 sm:px-4 py-2.5 rounded-lg text-sm transition-all text-center whitespace-nowrap ${activeTab === 'codes' ? 'bg-indigo-600 text-white font-bold shadow-md' : 'text-base-content/60 font-medium hover:text-white hover:bg-white/5'}`} onClick={() => setActiveTab('codes')}>Çıkış Kodları</button>
                    <button type="button" className={`px-3 sm:px-4 py-2.5 rounded-lg text-sm transition-all text-center whitespace-nowrap ${activeTab === 'faq' ? 'bg-indigo-600 text-white font-bold shadow-md' : 'text-base-content/60 font-medium hover:text-white hover:bg-white/5'}`} onClick={() => setActiveTab('faq')}>S.S.S.</button>
                </div>
            </div>

            <div className="w-full max-w-4xl bg-[#16191d] rounded-xl shadow-2xl border border-base-300 p-6 sm:p-8 animate-fade-in">
                {activeTab === 'usage' && <UsageTab />}
                {activeTab === 'rights' && <RightsTab />}
                {activeTab === 'codes' && <TerminationCodesTab />}
                {activeTab === 'faq' && <FaqTab />}
            </div>

        </div>
    );
}
