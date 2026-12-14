import SwiftUI

struct MoreView: View {
    @Environment(SessionStore.self) private var session
    @Environment(AppData.self) private var data

    @State private var currency = ""
    @State private var savingCurrency = false
    @State private var error: String?
    @State private var confirmSignOut = false
    @AppStorage(Appearance.storageKey) private var appearance = Appearance.system.rawValue

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    if let user = session.user {
                        Section {
                            HStack(spacing: 14) {
                                Text(String(user.name.prefix(1)).uppercased())
                                    .font(.title2.bold())
                                    .foregroundStyle(Color.esOnForest)
                                    .frame(width: 52, height: 52)
                                    .background(Color.esForest, in: Circle())
                                    .accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(user.name).font(.headline)
                                    Text(user.email).font(.subheadline).foregroundStyle(Color.esMuted)
                                }
                            }
                            .padding(.vertical, 4)
                        }
    
                        Section("Appearance") {
                            Picker("Appearance", selection: $appearance) {
                                ForEach(Appearance.allCases) { Text($0.label).tag($0.rawValue) }
                            }
                            .pickerStyle(.segmented)
                            .onChange(of: appearance) { Haptics.tap() }
                        }

                        Section {
                            Picker("Base currency", selection: $currency) {
                                ForEach(Currencies.all, id: \.code) { Text("\($0.code) · \($0.name)").tag($0.code) }
                            }
                            .disabled(savingCurrency)
                        } footer: {
                            Text("Totals across accounts and budgets are shown in this currency. Amounts in other currencies are estimated.")
                        }
    
                        Section {
                            method("Email and password", connected: user.hasPassword)
                            method("Google", connected: user.googleLinked)
                            method("Facebook", connected: user.facebookLinked)
                            method("Apple", connected: user.appleLinked ?? false)
                            Link("Manage sign-in methods on the website", destination: AppConfig.manageAccountURL)
                        } header: {
                            Text("Sign-in methods")
                        }
                    }
    
                    if let error {
                        Section { Text(error).foregroundStyle(Color.esDown).font(.footnote) }
                    }
    
                    Section("About") {
                        Link("Privacy Policy", destination: AppConfig.privacyURL)
                        Link("Terms of Service", destination: AppConfig.termsURL)
                        Link("entrasave.com", destination: AppConfig.website)
                        LabeledContent("Version", value: AppConfig.version)
                    }
    
                    Section {
                        Button("Sign out") { confirmSignOut = true }
                        NavigationLink("Delete account") { DeleteAccountView() }
                            .foregroundStyle(Color.esDown)
                    }
                }
                .listRowBackground(Color.esCard)
            }
            .scrollContentBackground(.hidden)
            .background(Color.esPage)
            .navigationTitle("More")
            .onAppear { currency = session.user?.baseCurrency ?? "" }
            .onChange(of: currency) { old, new in
                guard !old.isEmpty, new != session.user?.baseCurrency else { return }
                Task { await saveCurrency(new) }
            }
            .confirmationDialog("Sign out of EntraSave?", isPresented: $confirmSignOut, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) { Task { await session.signOut() } }
            } message: {
                Text("You'll be signed out on all your devices, including the website.")
            }
        }
    }

    private func method(_ label: String, connected: Bool) -> some View {
        LabeledContent(label) {
            Text(connected ? "Connected" : "Not connected")
                .foregroundStyle(connected ? Color.esMoney : Color.esMuted)
        }
    }

    private func saveCurrency(_ code: String) async {
        savingCurrency = true
        error = nil
        do {
            try await data.api.updateCurrency(code)
            await session.refreshUser()
            await data.didChange()
            Haptics.success()
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription
            currency = session.user?.baseCurrency ?? currency
        }
        savingCurrency = false
    }
}

/// Apple requires apps that create accounts to let people delete them in the app.
struct DeleteAccountView: View {
    @Environment(SessionStore.self) private var session

    @State private var password = ""
    @State private var confirm = ""
    @State private var pending = false
    @State private var error: String?

    private var hasPassword: Bool { session.user?.hasPassword ?? false }
    private var ready: Bool { confirm == "DELETE" && (!hasPassword || !password.isEmpty) }

    var body: some View {
        Form {
            Group {
                Section {
                    Text("This permanently erases your EntraSave account and everything in it: accounts, transactions, categories, budgets, calendar notes and your password vault. You'll be signed out everywhere. It can't be undone.")
                        .font(.subheadline)
                }
                Section {
                    if hasPassword {
                        SecureField("Password", text: $password).textContentType(.password)
                    }
                    TextField("Type DELETE to confirm", text: $confirm)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                }
                if let error {
                    Section { Text(error).foregroundStyle(Color.esDown).font(.footnote) }
                }
                Section {
                    Button(role: .destructive, action: submit) {
                        if pending { ProgressView() } else { Text("Delete my account") }
                    }
                    .disabled(!ready || pending)
                }
            }
            .listRowBackground(Color.esCard)
        }
        .scrollContentBackground(.hidden)
        .background(Color.esPage)
        .navigationTitle("Delete account")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func submit() {
        pending = true
        error = nil
        Task {
            do {
                try await session.deleteAccount(password: hasPassword ? password : nil)
            } catch {
                self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't delete the account. Please try again."
                Haptics.warning()
                pending = false
            }
        }
    }
}
