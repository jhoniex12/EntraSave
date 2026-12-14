import AuthenticationServices
import SwiftUI

struct SignInView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.colorScheme) private var colorScheme

    private enum Mode: String, CaseIterable { case signIn = "Sign in", signUp = "Create account" }

    @State private var mode: Mode = .signIn
    @State private var email = ""
    @State private var password = ""
    @State private var displayName = ""
    @State private var pending = false
    @State private var error: String?
    @State private var providers: AuthProviders?
    @State private var appleNonce = ""
    @FocusState private var focused: Field?

    private enum Field { case name, email, password }

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                header

                if let notice = session.notice {
                    Text(notice)
                        .font(.footnote)
                        .foregroundStyle(Color.esInk2)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.esSoft, in: RoundedRectangle(cornerRadius: 12))
                }

                providerButtons

                Picker("Mode", selection: $mode) {
                    ForEach(Mode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                VStack(spacing: 12) {
                    if mode == .signUp {
                        TextField("Display name (optional)", text: $displayName)
                            .textContentType(.name)
                            .focused($focused, equals: .name)
                            .fieldStyle()
                    }
                    TextField("Email", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($focused, equals: .email)
                        .fieldStyle()
                    SecureField("Password", text: $password)
                        .textContentType(mode == .signIn ? .password : .newPassword)
                        .focused($focused, equals: .password)
                        .submitLabel(.go)
                        .onSubmit(submit)
                        .fieldStyle()
                    if mode == .signUp {
                        Text("At least 8 characters, with uppercase and lowercase letters, a number and a special character.")
                            .font(.caption)
                            .foregroundStyle(Color.esMuted)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }

                if let error {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(Color.esDown)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityLabel("Error: \(error)")
                }

                Button(action: submit) {
                    Group {
                        if pending { ProgressView().tint(Color.esOnForest) } else { Text(mode.rawValue) }
                    }
                    .font(.headline)
                    .frame(maxWidth: .infinity, minHeight: 50)
                }
                .buttonStyle(.borderedProminent)
                .tint(Color.esForest)
                .foregroundStyle(Color.esOnForest)
                .clipShape(Capsule())
                .disabled(pending || email.isEmpty || password.count < 8)

                HStack(spacing: 16) {
                    Link("Privacy", destination: AppConfig.privacyURL)
                    Link("Terms", destination: AppConfig.termsURL)
                }
                .font(.footnote)
            }
            .padding(24)
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.esPage.ignoresSafeArea())
        .task { providers = try? await session.api.providers() }
        .onChange(of: mode) { error = nil }
    }

    private var header: some View {
        VStack(spacing: 10) {
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 72, height: 72)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                .accessibilityHidden(true)
            Text("EntraSave").font(.largeTitle.bold()).foregroundStyle(Color.esInk)
            Text("Your money, made simple.").font(.subheadline).foregroundStyle(Color.esMuted)
        }
        .padding(.top, 24)
    }

    @ViewBuilder
    private var providerButtons: some View {
        VStack(spacing: 10) {
            // Sign in with Apple is offered whenever other providers are (App Review 4.8).
            if providers?.appleNativeEnabled ?? false {
                SignInWithAppleButton(.continue) { request in
                    appleNonce = WebSignIn.randomURLSafe(bytes: 32)
                    request.requestedScopes = [.fullName, .email]
                    request.nonce = WebSignIn.sha256Hex(appleNonce)
                } onCompletion: { result in
                    handleApple(result)
                }
                .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
                .frame(height: 50)
                .clipShape(Capsule())
                .disabled(pending)
            }
            if providers?.googleEnabled ?? false {
                providerButton("Continue with Google", logo: "GoogleLogo", provider: .google)
            }
            if providers?.facebookEnabled ?? false {
                providerButton("Continue with Facebook", logo: "FacebookLogo", provider: .facebook)
            }
        }
    }

    private func providerButton(_ title: String, logo: String, provider: SignInProvider) -> some View {
        Button {
            run { try await session.signIn(with: provider) }
        } label: {
            HStack(spacing: 10) {
                Image(logo)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 20, height: 20)
                    .accessibilityHidden(true)
                Text(title).font(.headline)
            }
            .foregroundStyle(Color.esInk)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(Color.esCard, in: Capsule())
            .overlay(Capsule().stroke(Color.esInk.opacity(0.18)))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(pending)
        .opacity(pending ? 0.6 : 1)
    }

    private func handleApple(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential else { return }
            let nonce = appleNonce
            run { try await session.signIn(with: credential, rawNonce: nonce) }
        case .failure(let failure):
            if (failure as? ASAuthorizationError)?.code != .canceled {
                error = "Sign in with Apple didn't finish. Please try again."
            }
        }
    }

    private func submit() {
        guard !pending, !email.isEmpty, password.count >= 8 else { return }
        focused = nil
        let email = email.trimmingCharacters(in: .whitespaces)
        let name = displayName.trimmingCharacters(in: .whitespaces)
        run {
            if mode == .signIn {
                try await session.signIn(email: email, password: password)
            } else {
                try await session.signUp(email: email, password: password, displayName: name.isEmpty ? nil : name)
            }
        }
    }

    private func run(_ work: @escaping () async throws -> Void) {
        pending = true
        error = nil
        Task {
            do {
                try await work()
                Haptics.success()
            } catch {
                self.error = (error as? LocalizedError)?.errorDescription ?? "Something went wrong. Please try again."
                Haptics.warning()
            }
            pending = false
        }
    }
}

private extension View {
    func fieldStyle() -> some View {
        padding(.horizontal, 14)
            .frame(minHeight: 50)
            .background(Color.esCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.esLine))
    }
}
