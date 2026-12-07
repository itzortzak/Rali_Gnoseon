# Deployment στο GitHub Pages

Η εφαρμογή είναι ένα αυτοτελές `index.html` και δεν απαιτεί μεταγλώττιση ή διακομιστή.

1. Στο GitHub άνοιξε **Settings → Pages** του αποθετηρίου.
2. Διάλεξε **Build and deployment → Source: GitHub Actions**, εφόσον δεν είναι ήδη ενεργό.
3. Δες την καρτέλα **Actions → Validate, deploy and release**. Οι έλεγχοι μηχανής, πηγών και browser πρέπει να περάσουν πριν από δημοσίευση. Ο `validate` ελέγχει τον κώδικα, ο `pages` επιχειρεί δημοσίευση και ο `release` δημιουργεί την έκδοση που δηλώνεται στο `VERSION`.
4. Μετά από επιτυχημένο deployment, η διεύθυνση αναμένεται να είναι https://itzortzak.github.io/Rali_Gnoseon/.

Αν ο `pages` αποτύχει λόγω ρυθμίσεων του αποθετηρίου, ενεργοποίησε χειροκίνητα τα GitHub Pages και επανεκτέλεσε το workflow.

Το Release που δηλώνεται στο `VERSION` δημιουργείται μία φορά μετά από επιτυχημένους ελέγχους. Περιλαμβάνει ZIP με το παιχνίδι, δεδομένα ερωτήσεων και τεκμηρίωση. Για αποτυχία του release έλεγξε τα δικαιώματα GitHub Actions για `contents: write`.
