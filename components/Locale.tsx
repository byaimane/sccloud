"use client"
import { useEffect, useContext, createContext, useState } from "react"
import { Globe2 } from "lucide-react"
type Brand = { brand: string; logo: string; color: string }
const standard = { brand: "ResumeCraft", logo: "", color: "#2e5be8" }
const context = createContext({
  t: (s: string) => s,
  lang: "en",
  set: (_s: string) => {},
  brand: standard,
})
export function useLocale() {
  return useContext(context)
}
export function LanguageSelect() {
  const { lang, set } = useLocale()
  return (
    <label className="row langPick">
      <Globe2 />
      <select aria-label="Language" value={lang} onChange={(e) => set(e.target.value)}>
        <option value="en">English</option>
        <option value="fr">Français</option>
        <option value="ar">العربية</option>
      </select>
    </label>
  )
}
export function Site({ children }: { children: React.ReactNode }) {
  const [lang, select] = useState("en"),
    [brand, update] = useState<Brand>(standard)
  useEffect(() => {
    const path = location.pathname
    if (path === "/" || path === "/home") {
      try {
        select(localStorage.getItem("rc:lang") || "en")
      } catch {}
    }
    if (path === "/" || path === "/home" || path === "/admin") {
      fetch("/api/catalog")
        .then((r) => r.json())
        .then((d) => {
          if (d.brand) {
            update(d.brand)
            document.documentElement.style.setProperty("--blue", d.brand.color)
            document.documentElement.style.setProperty("--action", d.brand.color)
          }
        })
        .catch(() => {})
    }
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {})
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"
  }, [lang])
  function set(s: string) {
    select(s)
    try {
      localStorage.setItem("rc:lang", s)
    } catch {}
  }
  function t(s: string) {
    return lang === "en" ? s : dictionary[s]?.[lang === "ar" ? 1 : 0] || s
  }
  return <context.Provider value={{ lang, t, set, brand }}>{children}</context.Provider>
}
const dictionary: Record<string, string[]> = Object.fromEntries(
  `My resumes|Mes CV|سيرتي الذاتية
Career hub|Espace carrière|مساحة العمل
Saved|Enregistré|محفوظ
Download|Télécharger|تنزيل
Undo|Annuler|تراجع
Redo|Rétablir|إعادة
Content|Contenu|المحتوى
Templates|Modèles|القوالب
Design|Style|التصميم
AI Tools|Outils IA|أدوات ذكية
Personal details|Coordonnées|البيانات الشخصية
Resume strength|Qualité du CV|قوة السيرة
View tips|Conseils|نصائح
Hide tips|Masquer|إخفاء
First name|Prénom|الاسم
Last name|Nom|اسم العائلة
Job title|Poste|المسمى الوظيفي
Email|E-mail|البريد الإلكتروني
Phone|Téléphone|الهاتف
Location|Lieu|الموقع
Website|Site web|الموقع الإلكتروني
Additional link|Autre lien|رابط إضافي
Change photo|Changer de photo|تغيير الصورة
Upload photo|Ajouter une photo|تحميل صورة
Remove|Supprimer|حذف
Add more details|Plus de détails|إضافة تفاصيل
Hide additional details|Moins de détails|إخفاء التفاصيل
Professional summary|Profil professionnel|الملخص المهني
Work experience|Expérience professionnelle|الخبرة المهنية
Education|Formation|التعليم
Skills|Compétences|المهارات
Projects|Projets|المشاريع
Languages|Langues|اللغات
Certifications|Certifications|الشهادات
Achievements|Réalisations|الإنجازات
Custom section|Rubrique libre|قسم مخصص
Section heading|Titre de rubrique|عنوان القسم
Skills, separated by commas|Compétences séparées par des virgules|مهارات مفصولة بفواصل
Text|Texte|النص
Title|Titre|العنوان
Degree|Diplôme|الدرجة
School|Établissement|المدرسة
Dates|Dates|التواريخ
Organization|Organisation|المؤسسة
Highlights · one bullet per line|Faits marquants · un par ligne|أهم الإنجازات · نقطة في كل سطر
Add entry|Ajouter une entrée|إضافة عنصر
Remove section|Supprimer la rubrique|حذف القسم
Add section|Ajouter une rubrique|إضافة قسم
Choose a template|Choisir un modèle|اختر قالبًا
Design settings|Mise en page|إعدادات التصميم
Change standard section headings|Traduire les titres de rubrique|تغيير عناوين الأقسام
Choose a language|Choisir une langue|اختر لغة
Accent color|Couleur principale|اللون الرئيسي
Font family|Police|نوع الخط
Font size|Taille du texte|حجم الخط
Line spacing|Interligne|تباعد الأسطر
Page margins|Marges|هوامش الصفحة
Paper size|Format papier|حجم الورق
Reset formatting|Réinitialiser le style|إعادة ضبط التنسيق
Writing assistant|Assistant de rédaction|مساعد الكتابة
Tool|Outil|الأداة
Experience bullets|Points clés du parcours|نقاط الخبرة
Improve grammar|Corriger la grammaire|تصحيح القواعد
Suggest skills|Suggérer des compétences|اقتراح مهارات
Cover letter|Lettre de motivation|خطاب التقديم
Resume review|Analyse du CV|مراجعة السيرة
Job match|Compatibilité avec le poste|مطابقة الوظيفة
Tailor resume|Cibler une offre|تخصيص السيرة
Interview practice|Simulation d’entretien|التدريب على المقابلة
LinkedIn profile|Profil LinkedIn|ملف لينكد إن
Translate resume|Traduire le CV|ترجمة السيرة
Job description|Description du poste|وصف الوظيفة
Create local draft|Créer un brouillon local|إنشاء مسودة محلية
Choose a cloud model|Choisir un modèle IA|اختر نموذجًا
Account & credits|Compte et crédits|الحساب والرصيد
Translate to|Traduire en|ترجمة إلى
Save text|Enregistrer le texte|حفظ النص
Preview|Aperçu|معاينة
Edit resume|Modifier le CV|تعديل السيرة
Rename resume|Renommer le CV|تغيير اسم السيرة
Rename|Renommer|تغيير الاسم
New resume|Nouveau CV|سيرة جديدة
Create from sample|Utiliser l’exemple|إنشاء من المثال
Import|Importer|استيراد
Download resume|Télécharger le CV|تنزيل السيرة
Download PDF|Télécharger le PDF|تنزيل PDF
Editable Word document|Fichier Word modifiable|مستند وورد قابل للتعديل
Print or save locally|Imprimer ou enregistrer|طباعة أو حفظ محليًا
Backup for re-import|Copie de sauvegarde|نسخة احتياطية
Account|Compte|الحساب
Password|Mot de passe|كلمة المرور
Continue with Google|Continuer avec Google|المتابعة عبر جوجل
Sign in|Se connecter|تسجيل الدخول
Create account|Créer un compte|إنشاء حساب
Back to sign in|Retour à la connexion|العودة لتسجيل الدخول
First time here? Create an account|Première visite ? Créer un compte|أول زيارة؟ أنشئ حسابًا
Jobs|Emplois|الوظائف
Share|Partager|مشاركة
Rewards|Bonus|المكافآت
Support|Assistance|الدعم
Job applications|Candidatures|طلبات التوظيف
Add job|Ajouter un poste|إضافة وظيفة
Company|Entreprise|الشركة
Follow-up|Relance|المتابعة
Stage|Étape|المرحلة
Notes|Notes|ملاحظات
Save|Enregistrer|حفظ
Cancel|Annuler|إلغاء
All|Tout|الكل
Applied|Envoyée|تم التقديم
Interview|Entretien|مقابلة
Offer|Offre|عرض
Closed|Clôturé|مغلق
No applications here yet|Aucune candidature|لا توجد طلبات هنا
Track a role, save notes and set your next follow-up.|Ajoutez un poste, des notes et une date de relance.|تابع الوظيفة واحفظ ملاحظاتك وحدد موعد المتابعة.
Applications are saved on this device.|Les candidatures sont enregistrées sur cet appareil.|تُحفظ الطلبات على هذا الجهاز.
Edit|Modifier|تعديل
Copied|Copié|تم النسخ
Sign in to use this feature.|Connectez-vous pour utiliser cette fonction.|سجل الدخول لاستخدام هذه الميزة.
Publish a snapshot|Publier une copie|نشر نسخة
Page type|Type de page|نوع الصفحة
Resume link|Lien du CV|رابط السيرة
Portfolio website|Site portfolio|موقع الأعمال
Anyone with the link can see your name, role and all sections. Check for private details in your text.|Votre nom, votre poste et toutes les rubriques seront visibles par toute personne disposant du lien. Vérifiez vos données.|يمكن لأي شخص لديه الرابط رؤية الاسم والمسمى وجميع الأقسام. تحقق من خصوصية النص.
Include photo and contact information|Inclure la photo et les coordonnées|تضمين الصورة وبيانات الاتصال
I agree to publish this copy.|J’accepte de publier cette copie.|أوافق على نشر هذه النسخة.
View plans|Voir les offres|عرض الخطط
Create link|Créer un lien|إنشاء رابط
Open|Ouvrir|فتح
Copy link|Copier le lien|نسخ الرابط
Revoke|Révoquer|إلغاء الرابط
Invite a friend|Inviter un ami|دعوة صديق
credits|crédits|رصيد
on a referred member’s first payment.|sur le premier paiement du filleul.|على أول دفعة من العضو المدعو.
Pending|En attente|قيد الانتظار
Paid|Payé|مدفوع
Referral code|Code de parrainage|رمز الإحالة
Apply referral|Valider le code|تطبيق الرمز
Start Premium trial|Essayer Premium|بدء تجربة بريميوم
days|jours|أيام
Subject|Objet|الموضوع
How can we help?|Comment pouvons-nous vous aider ?|كيف نساعدك؟
Submit ticket|Envoyer la demande|إرسال التذكرة
Receive product news by email|Recevoir les actualités par e-mail|تلقي الأخبار بالبريد
Blog|Blog|المدونة
Pricing|Tarifs|الأسعار
Open editor|Ouvrir l’éditeur|فتح المحرر
Online resume builder|Créateur de CV en ligne|منشئ السيرة الذاتية
Build a job-winning resume|Créez un CV convaincant|أنشئ سيرة مهنية
in minutes.|en quelques minutes.|في دقائق.
Create my resume|Créer mon CV|أنشئ سيرتي
No account required|Sans inscription|دون حساب
Find your style|Choisissez votre style|اختر أسلوبك
Cloud plans|Abonnements|خطط الاشتراك
Try for free|Essayer gratuitement|جرّب مجانًا
View account options|Voir mon compte|عرض الحساب
Turn your experience into a polished CV. Edit a real example, see every change live and export a PDF you can send today.|Valorisez votre expérience avec un CV soigné. Modifiez un exemple, visualisez le résultat et exportez votre PDF.|حوّل خبراتك إلى سيرة متقنة. عدّل مثالًا وعاين التغييرات مباشرةً ونزّل ملف PDF.`
    .split("\n")
    .map((row) => {
      const [en, fr, ar] = row.split("|")
      return [en, [fr, ar]]
    }),
)
