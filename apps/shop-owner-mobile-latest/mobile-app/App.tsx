import { translations, type Language } from './src/localization/translations';
import NotificationsScreen from './src/screens/notifications/NotificationsScreen';
import NotificationDetailsScreen from './src/screens/notifications/NotificationDetailsScreen';
import PaymentInformationScreen from './src/screens/payments/PaymentInformationScreen';
import { loadRelatedRecords } from './src/services/loadRelatedRecords';
import PaymentHistoryScreen from './src/screens/payments/PaymentHistoryScreen';
import PaymentDetailsScreen from './src/screens/payments/PaymentDetailsScreen';
import MyDeliveriesScreen from './src/screens/deliveries/MyDeliveriesScreen';
import DeliveryDetailsScreen from './src/screens/deliveries/DeliveryDetailsScreen';
import ConfirmDeliveryScreen, { type DeliveryItemQuantityInput } from './src/screens/deliveries/ConfirmDeliveryScreen';
import ReportDeliveryIssueScreen from './src/screens/deliveries/ReportDeliveryIssueScreen';
import DeliveryIssueDetailsScreen from './src/screens/deliveries/DeliveryIssueDetailsScreen';
import MyPurchaseOrdersScreen from './src/screens/orders/MyPurchaseOrdersScreen';
import PurchaseOrderDetailsScreen from './src/screens/orders/PurchaseOrderDetailsScreen';
import ApprovalResultScreen from './src/screens/purchasing/ApprovalResultScreen';
import ApprovalDetailsScreen from './src/screens/purchasing/ApprovalDetailsScreen';
import CollectiveApprovalScreen from './src/screens/purchasing/CollectiveApprovalScreen';
import QuestionDetailsScreen from './src/screens/purchasing/QuestionDetailsScreen';
import RaiseQuestionScreen from './src/screens/purchasing/RaiseQuestionScreen';
import MyQuestionsScreen from './src/screens/purchasing/MyQuestionsScreen';
import SupplierQuotationsScreen from './src/screens/purchasing/SupplierQuotationsScreen';
import QuotationDetailsScreen from './src/screens/purchasing/QuotationDetailsScreen';
import ConsolidatedDemandScreen from './src/screens/purchasing/ConsolidatedDemandScreen';
import MoqStatusScreen from './src/screens/purchasing/MoqStatusScreen';
import MyRequestsScreen, { type PurchaseRequest } from './src/screens/purchasing/MyRequestsScreen';
import RequestDetailsScreen from './src/screens/purchasing/RequestDetailsScreen';
import ReviewRequestScreen from './src/screens/purchasing/ReviewRequestScreen';
import SubmissionConfirmationScreen from './src/screens/purchasing/SubmissionConfirmationScreen';
import CycleProductsScreen from './src/screens/purchasing/CycleProductsScreen';
import SelectQuantitiesScreen from './src/screens/purchasing/SelectQuantitiesScreen';
import PurchasingCyclesScreen from './src/screens/purchasing/PurchasingCyclesScreen';
import CycleDetailsScreen from './src/screens/purchasing/CycleDetailsScreen';
import ProductCatalogueScreen from './src/screens/catalogue/ProductCatalogueScreen';
import ProductDetailsScreen from './src/screens/catalogue/ProductDetailsScreen';
import ProfileScreen from './src/screens/profile/ProfileScreen';
import EditProfileScreen from './src/screens/profile/EditProfileScreen';
import ShopDetailsScreen from './src/screens/profile/ShopDetailsScreen';
import DashboardScreen from './src/screens/dashboard/DashboardScreen';
import ContactScreen from './src/screens/auth/ContactScreen';
import ResetPasswordScreen from './src/screens/auth/ResetPasswordScreen';
import ForgotPasswordScreen from './src/screens/auth/ForgotPasswordScreen';
import LoginScreen from './src/screens/auth/LoginScreen';
import PendingAssignmentScreen from './src/screens/auth/PendingAssignmentScreen';
import { AuthService } from './src/services/authService';
import { setUnauthorizedHandler } from './src/services/apiClient';
import { TokenStorage } from './src/services/tokenStorage';
import type { AuthState, ShopProfileData } from './src/types/auth';
import { CatalogueService } from './src/services/catalogueService';
import { isCycleOpen, PurchasingService, type NextCycleDemand } from './src/services/purchasingService';
import { OrderService } from './src/services/orderService';
import { PaymentService } from './src/services/paymentService';
import { NotificationService, NOTIFICATION_PAGE_SIZE, type ShopNotification } from './src/services/notificationService';
import type { UiCatalogueProduct } from './src/types/catalogue';
import type {
  UiCycle,
  BackendConsolidationRun,
  BackendRequestHistory,
  BackendChangeRequest,
} from './src/types/purchasing';
import type { BackendShopLiability, SubmitShopPaymentInput } from './src/types/payments';

import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Image,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Platform,
  Alert,
  Modal,
} from 'react-native';

type Screen =
  | 'splash'
  | 'login'
  | 'pendingAssignment'
  | 'forgot'
  | 'reset'
  | 'contact'
  | 'dashboard'
  | 'profile'
  | 'editProfile'
  | 'shopDetails'
  | 'products'
  | 'productDetails'
  | 'purchasingCycles'
  | 'cycleDetails'
  | 'cycleProducts'
  | 'selectQuantities'
  | 'reviewRequest'
  | 'submissionConfirmation'
  | 'myRequests'
  | 'requestDetails'
  | 'consolidatedDemand'
  | 'moqStatus'
  | 'quotations'
  | 'quotationDetails'
  | 'raiseQuestion'
  | 'myQuestions'
  | 'questionDetails'
  | 'collectiveApproval'
  | 'approvalDetails'
  | 'approvalResult'
  | 'myPurchaseOrders'
  | 'purchaseOrderDetails'
  | 'myDeliveries'
  | 'deliveryDetails'
  | 'confirmDelivery'
  | 'reportDeliveryIssue'
  | 'deliveryIssueDetails'
  | 'paymentInformation'
  | 'paymentHistory'
  | 'paymentDetails'
  | 'notifications'
  | 'notificationDetails';

const C = {
  navy: '#063B60',
  darkNavy: '#052F50',
  teal: '#078C96',
  lightTeal: '#DDF7F8',
  pale: '#EAF8FC',
  white: '#FFFFFF',
  text: '#123D60',
  grey: '#71869A',
  border: '#B8D9E8',
  green: '#079C8B',
  red: '#D93636',
};


const InputField = ({
  placeholder,
  value,
  onChangeText,
  icon,
  secureTextEntry,
  showToggle,
  onToggle,
  keyboardType,
}: {
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  icon: string;
  secureTextEntry?: boolean;
  showToggle?: boolean;
  onToggle?: () => void;
  keyboardType?: 'default' | 'email-address';
}) => (
  <View style={styles.inputContainer}>
    <Text style={styles.inputIcon}>{icon}</Text>

    <TextInput
      style={styles.input}
      placeholder={placeholder}
      placeholderTextColor={C.grey}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={secureTextEntry}
      keyboardType={keyboardType || 'default'}
      autoCapitalize="none"
      autoCorrect={false}
    />

    {showToggle && (
      <TouchableOpacity onPress={onToggle}>
        <Text style={styles.eyeIcon}>
          {secureTextEntry ? '◉' : '◎'}
        </Text>
      </TouchableOpacity>
    )}
  </View>
);

type LanguageModalProps = {
  visible: boolean;
  language: Language;
  selectTitle: string;
  styles: any;
  onClose: () => void;
  onSelect: (code: Language) => void;
};

function LanguageModalView({
  visible,
  language,
  selectTitle,
  styles,
  onClose,
  onSelect,
}: LanguageModalProps) {
  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={styles.languageModal}>
          <Text style={styles.modalTitle}>{selectTitle}</Text>

          {[
            { code: 'en' as Language, name: '🇬🇧  English' },
            { code: 'ta' as Language, name: '🇱🇰  தமிழ்' },
            { code: 'si' as Language, name: '🇱🇰  සිංහල' },
          ].map(item => (
            <TouchableOpacity
              key={item.code}
              style={styles.languageOption}
              onPress={() => {
                onSelect(item.code);
                onClose();
              }}
            >
              <Text style={styles.languageOptionText}>{item.name}</Text>
              {language === item.code && (
                <Text style={styles.selectedTick}>✓</Text>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('splash');
  const [previewMode, setPreviewMode] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [languageModal, setLanguageModal] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [supportMessage, setSupportMessage] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePassword, setProfilePassword] = useState('');
  const [showProfilePassword, setShowProfilePassword] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [productSearch, setProductSearch] = useState('');

  const [selectedCycle, setSelectedCycle] = useState<number>(0);

  const [selectedProduct, setSelectedProduct] = useState<{
    id: number;
    name: string;
    price: number;
    category: string;
    image: string;
    code?: string;
    brand?: string;
    brandName?: string;
    unitCode?: string;
    sizeOrVariant?: string;
    packagingDescription?: string;
    description?: string;
  } | null>(null);

  const [productQuantity, setProductQuantity] = useState(1);

  const [selectedCycleProductIds, setSelectedCycleProductIds] =
  useState<number[]>([]);


const [productQuantities, setProductQuantities] = useState<
  Record<number, number>
>({

});

const [requestNotes, setRequestNotes] = useState('');
const [myRequests, setMyRequests] = useState<PurchaseRequest[]>([]);
const [isLoadingRequests, setIsLoadingRequests] = useState(false);
const [requestsLoadError, setRequestsLoadError] = useState<string | null>(null);
const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
const [editingRequestId, setEditingRequestId] = useState<number | null>(null);
const [editingRequestRef, setEditingRequestRef] = useState<string | null>(null);
const [lastSubmittedRef, setLastSubmittedRef] = useState('');
const [lastSubmittedCycleName, setLastSubmittedCycleName] = useState('');
const [selectedRequestHistory, setSelectedRequestHistory] = useState<BackendRequestHistory[]>([]);
const [selectedRequestChanges, setSelectedRequestChanges] = useState<BackendChangeRequest[]>([]);
const [isLoadingRequestMeta, setIsLoadingRequestMeta] = useState(false);
const [isRequestActionBusy, setIsRequestActionBusy] = useState(false);
const [catalogueProducts, setCatalogueProducts] = useState<UiCatalogueProduct[]>([]);
const [catalogueCategories, setCatalogueCategories] = useState<string[]>([]);
const [isLoadingCatalogue, setIsLoadingCatalogue] = useState(false);
const [catalogueLoadError, setCatalogueLoadError] = useState(false);
const catalogueRequestSeqRef = useRef(0);
const catalogueInFlightRef = useRef<Promise<void> | null>(null);
const [purchasingCycles, setPurchasingCycles] = useState<UiCycle[]>([]);
const [isLoadingCycles, setIsLoadingCycles] = useState(false);
const [cyclesLoadError, setCyclesLoadError] = useState<string | null>(null);
const cyclesRequestSeqRef = useRef(0);
const cyclesInFlightRef = useRef<Promise<void> | null>(null);
const [consolidationRuns, setConsolidationRuns] = useState<BackendConsolidationRun[]>([]);
const [isLoadingConsolidation, setIsLoadingConsolidation] = useState(false);
const [consolidationError, setConsolidationError] = useState<string | null>(null);
const [ordersList, setOrdersList] = useState<any[]>([]);
const [isLoadingOrders, setIsLoadingOrders] = useState(false);
const [ordersLoadError, setOrdersLoadError] = useState<string | null>(null);
const [selectedOrderDetail, setSelectedOrderDetail] = useState<any | null>(null);
const [isLoadingOrderDetail, setIsLoadingOrderDetail] = useState(false);
const [orderDetailError, setOrderDetailError] = useState<string | null>(null);
const [deliveriesList, setDeliveriesList] = useState<any[]>([]);
const [isLoadingDeliveries, setIsLoadingDeliveries] = useState(false);
const [deliveryLoadError, setDeliveryLoadError] = useState(false);
const [deliveryDetailsUnavailable, setDeliveryDetailsUnavailable] = useState(false);
const [isConfirmingDelivery, setIsConfirmingDelivery] = useState(false);
const [paymentsList, setPaymentsList] = useState<any[]>([]);
const [obligationsList, setObligationsList] = useState<BackendShopLiability[]>([]);
const [financialSummary, setFinancialSummary] = useState<Awaited<ReturnType<typeof PaymentService.getFinancialSummary>> | null>(null);
const [isLoadingPayments, setIsLoadingPayments] = useState(false);
const [paymentLoadError, setPaymentLoadError] = useState(false);
const [obligationsLoadError, setObligationsLoadError] = useState(false);
const [summaryLoadError, setSummaryLoadError] = useState(false);
const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
const [isSubmittingCorrection, setIsSubmittingCorrection] = useState(false);
const [selectedRequestRef, setSelectedRequestRef] = useState('');
const [selectedQuotationId, setSelectedQuotationId] = useState('');
const [selectedQuestionId, setSelectedQuestionId] = useState('');
const [selectedApprovalId, setSelectedApprovalId] = useState('');
const [selectedOrderId, setSelectedOrderId] = useState('');
const [deliveryOrderFilter, setDeliveryOrderFilter] =
  useState<string | null>(null);
const [selectedDeliveryId, setSelectedDeliveryId] = useState('');
const [confirmedDeliveryIds, setConfirmedDeliveryIds] = useState<string[]>([]);
const [confirmedReceiptDetail, setConfirmedReceiptDetail] = useState<any | null>(null);
const [receiptCorrectionsList, setReceiptCorrectionsList] = useState<any[]>([]);
const [isLoadingConfirmations, setIsLoadingConfirmations] = useState(false);
const [confirmationReload, setConfirmationReload] = useState(0);
const sessionExpiredHandledRef = useRef(false);
  const [issueType, setIssueType] = useState<'Missing Products' | 'Damaged Products'>('Missing Products');
  const [issueSelectedProducts, setIssueSelectedProducts] = useState<string[]>([]);
  const [issueDescription, setIssueDescription] = useState('');
  const [deliveryIssueReports, setDeliveryIssueReports] = useState<{
    id: string; deliveryId: string; type: 'Missing Products' | 'Damaged Products';
    products: string[]; description: string; createdAt: string; status: string;
  }[]>([]);
  const [selectedDeliveryIssueId, setSelectedDeliveryIssueId] = useState('');
  const [paymentInstructionsOpen, setPaymentInstructionsOpen] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<'All' | 'Received' | 'Pending' | 'Failed'>('All');
  const [notificationFilter, setNotificationFilter] = useState<'All' | 'Purchasing' | 'Delivery' | 'System'>('All');
  const [selectedPaymentId, setSelectedPaymentId] = useState('');
  const [paymentOrderFilter, setPaymentOrderFilter] = useState<string | null>(null);
  const [paymentInformationBack, setPaymentInformationBack] = useState<Screen>('dashboard');
  const [paymentHistoryBack, setPaymentHistoryBack] = useState<Screen>('dashboard');
  const [purchaseOrderBack, setPurchaseOrderBack] = useState<Screen>('myPurchaseOrders');
  const [deliveryListBack, setDeliveryListBack] = useState<Screen>('myPurchaseOrders');
  const [contactBack, setContactBack] = useState<Screen>('login');
  const [selectedNotificationId, setSelectedNotificationId] = useState('');
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<ShopNotification[]>([]);
  const [notificationOffset, setNotificationOffset] = useState(0);
  const [notificationTotal, setNotificationTotal] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState(false);
  const [notificationReload, setNotificationReload] = useState(0);

const [questionCategory, setQuestionCategory] = useState<'Question' | 'Objection'>('Question');
const [questionText, setQuestionText] = useState('');
const [submittedQuestions] = useState<{
  id: string; quotationId: string; category: string; message: string; createdAt: string;
}[]>([]);


  const t = translations[language];


  // Shared bottom navigation used by all main application screens.
  const renderBottomNavigation = (
    active: 'dashboard' | 'products' | 'purchasingCycles' | 'myPurchaseOrders' | 'profile'
  ) => (
    <View style={styles.dashboardBottomNav}>
      <TouchableOpacity style={styles.navItem} onPress={() => setScreen('dashboard')}>
        <Text style={active === 'dashboard' ? styles.navIconActive : styles.navIcon}>⌂</Text>
        <Text style={active === 'dashboard' ? styles.navTextActive : styles.navText}>{t.navHome}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.navItem} onPress={() => setScreen('products')}>
        <Text style={active === 'products' ? styles.navIconActive : styles.navIcon}>▦</Text>
        <Text style={active === 'products' ? styles.navTextActive : styles.navText}>{t.navProducts}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.navItem} onPress={() => setScreen('purchasingCycles')}>
        <Text style={active === 'purchasingCycles' ? styles.navIconActive : styles.navIcon}>🛒</Text>
        <Text style={active === 'purchasingCycles' ? styles.navTextActive : styles.navText}>{t.navPurchasing}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.navItem} onPress={() => setScreen('myPurchaseOrders')}>
        <Text style={active === 'myPurchaseOrders' ? styles.navIconActive : styles.navIcon}>⬡</Text>
        <Text style={active === 'myPurchaseOrders' ? styles.navTextActive : styles.navText}>{t.navOrders}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.navItem} onPress={() => setScreen('profile')}>
        <Text style={active === 'profile' ? styles.navIconActive : styles.navIcon}>♙</Text>
        <Text style={active === 'profile' ? styles.navTextActive : styles.navText}>{t.navProfile}</Text>
      </TouchableOpacity>
    </View>
  );

  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    isLoading: true,
    token: null,
    user: null,
    accessScope: null,
    assignedShopId: null,
    shopOwnerStatus: null,
    error: null,
  });
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isCheckingAssignment, setIsCheckingAssignment] = useState(false);
  const [shopProfile, setShopProfile] = useState<ShopProfileData | null>(null);

  // Session hydration on application startup
  useEffect(() => {
    let isMounted = true;

    async function hydrate() {
      try {
        const session = await AuthService.hydrateSession();
        if (!isMounted) return;

        setAuthState(session);

        if (session.isAuthenticated && session.user) {
          setProfileName(session.user.full_name || '');
          setProfileEmail(session.user.email || '');
          setProfilePhone(session.user.phone || '');

          if (session.shopOwnerStatus === 'OPERATIONAL' && session.assignedShopId !== null) {
            setScreen('dashboard');
          } else if (session.shopOwnerStatus === 'PENDING') {
            setScreen('pendingAssignment');
          } else {
            // Unrecognized or non-shop-owner role
            setScreen('login');
          }
        } else {
          setScreen('login');
        }
      } catch {
        if (isMounted) {
          setScreen('login');
        }
      }
    }

    hydrate();

    return () => {
      isMounted = false;
    };
  }, []);

  const isValidEmail = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };

  const resetClientSessionState = () => {
    setAuthState({
      isAuthenticated: false,
      isLoading: false,
      token: null,
      user: null,
      accessScope: null,
      assignedShopId: null,
      shopOwnerStatus: null,
      error: null,
    });
    setPassword('');
    setProfileName('');
    setProfileEmail('');
    setProfilePhone('');
    setProfilePassword('');
    setShopProfile(null);
    setOrdersList([]);
    setNotifications([]);
    setReadNotificationIds([]);
    setSelectedNotificationId('');
    setNotificationOffset(0);
    setNotificationTotal(0);
    catalogueRequestSeqRef.current += 1;
    catalogueInFlightRef.current = null;
    setCatalogueProducts([]);
    setCatalogueCategories([]);
    setIsLoadingCatalogue(false);
    setCatalogueLoadError(false);
    setDeliveriesList([]);
    setPaymentsList([]);
    setObligationsList([]);
    setDeliveryLoadError(false);
    setDeliveryDetailsUnavailable(false);
    setPaymentLoadError(false);
    setObligationsLoadError(false);
    setMyRequests([]);
    setConsolidationRuns([]);
    setEditingRequestId(null);
    setEditingRequestRef(null);
    setLastSubmittedRef('');
    setLastSubmittedCycleName('');
    setSelectedRequestHistory([]);
    setSelectedRequestChanges([]);
    setSelectedOrderDetail(null);
    cyclesRequestSeqRef.current += 1;
    cyclesInFlightRef.current = null;
    setPurchasingCycles([]);
    setIsLoadingCycles(false);
    setCyclesLoadError(null);
    setRequestsLoadError(null);
    setOrdersLoadError(null);
    setOrderDetailError(null);
    setConfirmedDeliveryIds([]);
    setConfirmedReceiptDetail(null);
    setReceiptCorrectionsList([]);
    setSelectedOrderId('');
    setSelectedDeliveryId('');
    setSelectedRequestRef('');
    setDeliveryOrderFilter(null);
    setPaymentOrderFilter(null);
    setPaymentFilter('All');
    setNotificationFilter('All');
    setSelectedCategory('All');
    setProductSearch('');
    setSelectedCycle(0);
    setSelectedCycleProductIds([]);
    setProductQuantities({});
    setRequestNotes('');
    setPreviewMode(false);
    setScreen('login');
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (sessionExpiredHandledRef.current) return;
      sessionExpiredHandledRef.current = true;
      void TokenStorage.clearToken().finally(() => {
        resetClientSessionState();
        Alert.alert('Session Expired', 'Your session has expired. Please sign in again.');
      });
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  const handleLogout = async () => {
    let warning: string | undefined;
    try {
      const result = await AuthService.logout();
      warning = result?.warning;
    } catch (err: any) {
      warning = err?.message || 'Could not verify secure storage cleanup. Please restart the app.';
    } finally {
      sessionExpiredHandledRef.current = false;
      resetClientSessionState();
      if (warning) {
        Alert.alert('Logout Notice', warning);
      }
    }
  };

  const checkAssignmentStatus = async () => {
    setIsCheckingAssignment(true);
    try {
      const session = await AuthService.hydrateSession();
      setAuthState(session);

      if (session.isAuthenticated && session.user) {
        setProfileName(session.user.full_name || '');
        setProfileEmail(session.user.email || '');
        setProfilePhone(session.user.phone || '');

        if (session.shopOwnerStatus === 'OPERATIONAL' && session.assignedShopId !== null) {
          Alert.alert('BuyLink', 'Shop assignment verified! Welcome to your dashboard.');
          setScreen('dashboard');
        } else {
          Alert.alert(
            'Assignment Pending',
            'Your account is still awaiting an active shop assignment by the Association Administrator.'
          );
        }
      } else {
        setScreen('login');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not verify status. Please check your network.');
    } finally {
      setIsCheckingAssignment(false);
    }
  };

  const openPhone = () => {
    Alert.alert(t.contactNotConfigured, t.askPhone);
  };

  const openEmail = () => {
    Alert.alert(t.contactNotConfigured, t.askEmail);
  };

  const handleLogin = async () => {
    if (!isValidEmail(email.trim())) {
      Alert.alert('BuyLink', t.invalidEmail);
      return;
    }

    if (!password.trim()) {
      Alert.alert('BuyLink', t.enterPassword);
      return;
    }

    setIsLoggingIn(true);
    try {
      const loginData = await AuthService.login(email.trim(), password);
      // Immediately hydrate full access scope
      const session = await AuthService.hydrateSession();
      sessionExpiredHandledRef.current = false;
      setAuthState(session);

      setProfileName(loginData.user.full_name || '');
      setProfileEmail(loginData.user.email || '');
      setProfilePhone(session.user?.phone || loginData.user.phone || '');

      if (session.shopOwnerStatus === 'OPERATIONAL' && session.assignedShopId !== null) {
        setScreen('dashboard');
      } else if (session.shopOwnerStatus === 'PENDING') {
        setScreen('pendingAssignment');
      } else {
        Alert.alert(
          'Unauthorized Role',
          'This mobile application is strictly for registered BuyLink Shop Owners.'
        );
        await AuthService.logout();
        setScreen('login');
      }
    } catch (error: any) {
      const message =
        error?.message ||
        'Unable to log in. Please check your credentials or network connection.';
      Alert.alert('Sign In Failed', message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleForgotPassword = () => {
    if (!isValidEmail(email.trim())) {
      Alert.alert('BuyLink', t.invalidEmail);
      return;
    }

    Alert.alert(t.serviceUnavailable, t.resetBackend);
  };

  const handleResetPassword = () => {
    const validPassword =
      newPassword.length >= 8 &&
      /[A-Za-z]/.test(newPassword) &&
      /[0-9]/.test(newPassword);

    if (!validPassword) {
      Alert.alert('BuyLink', t.passwordRules);
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert('BuyLink', t.passwordMismatch);
      return;
    }

    Alert.alert(t.serviceUnavailable, t.changeBackend);
    return;
  
  };

  const handleSupport = () => {
    if (!supportMessage.trim()) {
      Alert.alert('BuyLink', t.describeIssue);
      return;
    }
  
    Alert.alert(t.contactNotConfigured, t.askEmail);
  };

  const fetchCatalogueData = async (options?: { force?: boolean }) => {
    if (!options?.force && catalogueInFlightRef.current) {
      return catalogueInFlightRef.current;
    }
    const requestId = ++catalogueRequestSeqRef.current;
    setIsLoadingCatalogue(true);
    setCatalogueLoadError(false);
    let pending: Promise<void> | null = null;
    pending = (async () => {
      try {
        const [prods, cats] = await Promise.all([
          CatalogueService.getProducts(),
          CatalogueService.getCategories(),
        ]);
        if (requestId !== catalogueRequestSeqRef.current) return;
        const adapted = prods.map(CatalogueService.adaptProductToUi);
        setCatalogueProducts(adapted);
        setCatalogueCategories(cats.map(c => c.category_name));
        setCatalogueLoadError(false);
      } catch (err) {
        if (requestId !== catalogueRequestSeqRef.current) return;
        console.log('Error fetching catalogue:', err);
        setCatalogueLoadError(true);
      } finally {
        if (requestId === catalogueRequestSeqRef.current) {
          setIsLoadingCatalogue(false);
        }
        if (catalogueInFlightRef.current === pending) {
          catalogueInFlightRef.current = null;
        }
      }
    })();
    catalogueInFlightRef.current = pending;
    return pending;
  };

  const fetchPurchasingData = async () => {
    if (cyclesInFlightRef.current) {
      return cyclesInFlightRef.current;
    }
    const requestId = ++cyclesRequestSeqRef.current;
    setIsLoadingCycles(true);
    setCyclesLoadError(null);
    let pending: Promise<void> | null = null;
    pending = (async () => {
      try {
        const cycles = await PurchasingService.getCycles();
        if (requestId !== cyclesRequestSeqRef.current) return;
        const adaptedCycles = cycles.map(PurchasingService.adaptCycleToUi);
        setPurchasingCycles(adaptedCycles);
        if (cycles.length > 0) {
          setSelectedCycle(prev => (prev === 0 ? cycles[0].id : prev));
        }
      } catch (err: any) {
        if (requestId !== cyclesRequestSeqRef.current) return;
        setCyclesLoadError(err?.message || 'Unable to load purchasing cycles.');
      } finally {
        if (requestId === cyclesRequestSeqRef.current) {
          setIsLoadingCycles(false);
        }
        if (cyclesInFlightRef.current === pending) {
          cyclesInFlightRef.current = null;
        }
      }
    })();
    cyclesInFlightRef.current = pending;
    return pending;
  };

  const fetchCycleConsolidation = async (cycleId: number) => {
    if (!cycleId) return;
    setIsLoadingConsolidation(true);
    setConsolidationError(null);
    try {
      const runs = await PurchasingService.getCycleConsolidation(cycleId);
      setConsolidationRuns(runs);
    } catch (err: any) {
      setConsolidationRuns([]);
      setConsolidationError(err?.message || 'Could not load association consolidation data.');
    } finally {
      setIsLoadingConsolidation(false);
    }
  };

  const fetchRequestsData = async () => {
    setIsLoadingRequests(true);
    setRequestsLoadError(null);
    try {
      const cycles = await PurchasingService.getCycles();
      const allRequests: PurchaseRequest[] = [];
      for (const cycle of cycles) {
        const reqs = await PurchasingService.getCycleRequests(cycle.id);
        for (const req of reqs) {
            const adapted = PurchasingService.adaptRequestToUi(req, cycle.cycle_name || cycle.cycle_code);
            allRequests.push({
              id: adapted.id,
              reference: adapted.reference,
              cycleId: adapted.cycleId,
              cycleName: adapted.cycleName,
              createdAt: adapted.createdAt,
              status: adapted.status,
              backendStatus: adapted.backendStatus,
              reviewedBy: adapted.reviewedBy,
              lockedAt: adapted.lockedAt,
              notes: adapted.notes,
              changeRequests: adapted.changeRequests,
              items: adapted.items.map(it => ({
                id: it.id,
                productId: it.productId,
                name: it.name,
                price: it.price,
                quantity: it.quantity,
                approvedQuantity: it.approvedQuantity,
                itemStatus: it.itemStatus,
                remarks: it.remarks,
                image: it.image,
                unitCode: it.unitCode,
              })),
            });
        }
      }
      setMyRequests(allRequests);
    } catch (err: any) {
      setRequestsLoadError(err?.message || 'Unable to load purchase requests.');
    } finally {
      setIsLoadingRequests(false);
    }
  };

  const fetchOrdersData = async () => {
    setIsLoadingOrders(true);
    setOrdersLoadError(null);
    try {
      const orders = await OrderService.getShopPurchaseOrders();
      const adapted = orders.map(OrderService.adaptOrderToUi).map(o => ({
        id: o.orderNumber || `PO-${o.id}`,
        purchaseOrderId: String(o.id),
        supplier: o.supplierName,
        cycle: o.cycleLabel,
        status: o.status,
        expectedDeliveryDate: o.expectedDeliveryDate,
        acknowledgementStatus: o.acknowledgementStatus,
        total: null,
        items: o.allocations.length > 0
          ? o.allocations.map(a => ({
              product: a.productName,
              unitCode: a.unitCode,
              quantity: a.allocatedQuantity,
              unitPrice: a.unitPrice,
              goodsValue: a.goodsValue,
            }))
          : [],
      }));
      setOrdersList(adapted);
    } catch (err: any) {
      setOrdersLoadError(err?.message || 'Unable to load purchase orders.');
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const fetchRequestMeta = async (reqId: number) => {
    setIsLoadingRequestMeta(true);
    try {
      const [historyRes, changeRes] = await Promise.allSettled([
        PurchasingService.getRequestHistory(reqId),
        PurchasingService.getRequestChangeRequests(reqId),
      ]);
      setSelectedRequestHistory(historyRes.status === 'fulfilled' ? historyRes.value : []);
      setSelectedRequestChanges(changeRes.status === 'fulfilled' ? changeRes.value : []);
    } finally {
      setIsLoadingRequestMeta(false);
    }
  };

  const fetchOrderDetail = async (poId: string, orderNumberId: string) => {
    setIsLoadingOrderDetail(true);
    setOrderDetailError(null);
    try {
      const po = await OrderService.getShopPurchaseOrderDetail(poId);
      const o = OrderService.adaptOrderToUi(po);
      setSelectedOrderDetail({
        id: o.orderNumber || orderNumberId,
        purchaseOrderId: String(o.id),
        supplier: o.supplierName,
        cycle: o.cycleLabel,
        status: o.status,
        expectedDeliveryDate: o.expectedDeliveryDate,
        acknowledgementStatus: o.acknowledgementStatus,
        total: null,
        items: o.allocations.map(a => ({
          product: a.productName,
          unitCode: a.unitCode,
          quantity: a.allocatedQuantity,
          unitPrice: a.unitPrice,
          goodsValue: a.goodsValue,
        })),
      });
    } catch (err: any) {
      setOrderDetailError(err?.message || 'Unable to load order allocation details.');
    } finally {
      setIsLoadingOrderDetail(false);
    }
  };

  const fetchDeliveriesData = async () => {
    setIsLoadingDeliveries(true);
    try {
      const { primary, related } = await loadRelatedRecords(
        () => OrderService.getShopDeliveries(),
        () => OrderService.getShopPurchaseOrders(),
      );
      setDeliveryDetailsUnavailable(related.status === 'rejected');
      if (primary.status === 'rejected') {
        setDeliveryLoadError(true);
        return;
      }
      const items = primary.value;
      const orders = related.status === 'fulfilled' ? related.value : [];

      const poMetaMap = new Map<
        string,
        {
          orderNumber: string;
          supplierName: string;
          productNamesByAllocId: Map<string, string>;
          unitCodesByAllocId: Map<string, string>;
        }
      >();
      orders.forEach(po => {
        const uiOrder = OrderService.adaptOrderToUi(po);
        const productNamesByAllocId = new Map<string, string>();
        const unitCodesByAllocId = new Map<string, string>();
        uiOrder.allocations.forEach(a => {
          productNamesByAllocId.set(String(a.id), a.productName);
          if (a.unitCode) {
            unitCodesByAllocId.set(String(a.id), a.unitCode);
          }
        });
        poMetaMap.set(String(po.id), {
          orderNumber: uiOrder.orderNumber,
          supplierName: uiOrder.supplierName,
          productNamesByAllocId,
          unitCodesByAllocId,
        });
      });

      const grouped = OrderService.groupDeliveryItemsByBatch(items);
      const adapted = grouped.map(g => {
        const poMeta = g.purchaseOrderId
          ? poMetaMap.get(String(g.purchaseOrderId))
          : undefined;
        return {
          id: g.id,
          orderId: poMeta?.orderNumber || g.orderId,
          purchaseOrderId: g.purchaseOrderId,
          isConfirmed: g.isConfirmed,
          supplier: poMeta?.supplierName || 'Assigned Supplier',
          status: g.status,
          expected: g.date,
          tracking: `TRK-${g.id}`,
          items: g.items.map(i => ({
            batchItemId: i.id,
            poAllocationId: i.poAllocationId,
            product:
              (i.poAllocationId &&
                poMeta?.productNamesByAllocId.get(String(i.poAllocationId))) ||
              i.productName,
            unitCode:
              (i.poAllocationId &&
                poMeta?.unitCodesByAllocId.get(String(i.poAllocationId))) ||
              undefined,
            quantity: i.quantityDispatched,
            batchItemStatus: i.batchItemStatus,
          })),
        };
      });
      setDeliveriesList(adapted);
      setDeliveryLoadError(false);
      setConfirmedDeliveryIds(
        grouped.filter(g => g.isConfirmed).map(g => g.id)
      );
    } catch (err) {
      setDeliveryLoadError(true);
    } finally {
      setIsLoadingDeliveries(false);
    }
  };

  const fetchPaymentsData = async () => {
    setIsLoadingPayments(true);
    setFinancialSummary(null);
    setSummaryLoadError(false);
    try {
      const [lists, summary] = await Promise.allSettled([
        loadRelatedRecords(() => PaymentService.getPayments(), () => PaymentService.getObligations()),
        PaymentService.getFinancialSummary(),
      ]);
      if (summary.status === 'fulfilled') setFinancialSummary(summary.value);
      else setSummaryLoadError(true);
      if (lists.status === 'rejected') throw lists.reason;
      const { primary, related } = lists.value;
      setObligationsLoadError(related.status === 'rejected');
      if (related.status === 'fulfilled') setObligationsList(related.value);
      else setObligationsList([]);
      setPaymentLoadError(primary.status === 'rejected');
      if (primary.status === 'rejected') {
        setPaymentsList([]);
        return;
      }
      const adapted = primary.value.map(tx => {
        const ui = PaymentService.adaptPaymentToUi(tx);
        return {
          id: ui.id,
          amount: ui.rawAmount,
          paymentAmount: String(tx.payment_amount),
          status: ui.status,
          date: ui.date,
          method: ui.method,
          transactionRef: ui.reference,
          orderId: ui.orderId,
          purchaseOrderIds: ui.purchaseOrderIds,
          allocations: tx.allocations,
          transactionNumber: ui.transactionNumber,
          verifiedAt: ui.verifiedAt,
        };
      });
      setPaymentsList(adapted);
    } catch {
      setPaymentLoadError(true);
      setObligationsLoadError(true);
      setSummaryLoadError(true);
      setPaymentsList([]);
      setObligationsList([]);
      setFinancialSummary(null);
    } finally {
      setIsLoadingPayments(false);
    }
  };

  const fetchShopProfile = async () => {
    try {
      const profile = await AuthService.getMyShopProfile();
      setShopProfile(profile);
    } catch (err) {
      console.log('Error fetching shop profile:', err);
    }
  };

  const refreshAllData = async () => {
    await Promise.allSettled([
      fetchShopProfile(),
      fetchCatalogueData(),
      fetchPurchasingData(),
      fetchRequestsData(),
      fetchOrdersData(),
      fetchDeliveriesData(),
      fetchPaymentsData(),
    ]);
  };

  useEffect(() => {
    if (!authState.isAuthenticated || authState.shopOwnerStatus !== 'OPERATIONAL' || authState.assignedShopId === null) {
      return;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) return refreshAllData();
      return null;
    });
    return () => { active = false; };
  }, [authState.isAuthenticated, authState.shopOwnerStatus, authState.assignedShopId]);

  useEffect(() => {
    if (
      screen !== 'products' ||
      !authState.isAuthenticated ||
      authState.shopOwnerStatus !== 'OPERATIONAL' ||
      authState.assignedShopId === null
    ) {
      return;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) return fetchCatalogueData();
      return null;
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, authState.isAuthenticated, authState.shopOwnerStatus, authState.assignedShopId]);

  useEffect(() => {
    if (
      screen !== 'purchasingCycles' ||
      !authState.isAuthenticated ||
      authState.shopOwnerStatus !== 'OPERATIONAL' ||
      authState.assignedShopId === null
    ) {
      return;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) return fetchPurchasingData();
      return null;
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, authState.isAuthenticated, authState.shopOwnerStatus, authState.assignedShopId]);

  useEffect(() => {
    let active = true;

    async function loadConfirmedDeliveryHistory() {
      const isReceiptFlowScreen =
        screen === 'deliveryDetails' ||
        screen === 'confirmDelivery' ||
        screen === 'reportDeliveryIssue';
      if (
        !isReceiptFlowScreen ||
        !selectedDeliveryId ||
        !authState.isAuthenticated ||
        authState.shopOwnerStatus !== 'OPERATIONAL'
      ) {
        if (active) {
          setConfirmedReceiptDetail(null);
          setReceiptCorrectionsList([]);
          setIsLoadingConfirmations(false);
        }
        return;
      }

      const currentDelivery = deliveriesList.find(d => d.id === selectedDeliveryId);
      const isConfirmed = Boolean(
        currentDelivery?.isConfirmed ||
        confirmedDeliveryIds.includes(selectedDeliveryId) ||
        currentDelivery?.items?.some(
          (it: any) =>
            it.batchItemStatus === 'RECEIPT_CONFIRMED' ||
            it.batchItemStatus === 'DISCREPANCY_REPORTED'
        )
      );

      if (!isConfirmed) {
        if (active) {
          setConfirmedReceiptDetail(null);
          setReceiptCorrectionsList([]);
          setIsLoadingConfirmations(false);
        }
        return;
      }

      setIsLoadingConfirmations(true);
      try {
        const confirmations = await OrderService.getDeliveryConfirmations(selectedDeliveryId);
        const receipts = Array.isArray(confirmations)
          ? confirmations
          : confirmations
            ? [confirmations]
            : [];
        const latestReceipt = receipts.at(-1) ?? null;
        if (!active) return;
        setConfirmedReceiptDetail(latestReceipt);

        const receiptItems = receipts.flatMap(r => r.items || []);
        if (receiptItems.length === 0) {
          setReceiptCorrectionsList([]);
          return;
        }

        const settledCorrections = await Promise.allSettled(
          receiptItems.map(ri => OrderService.getReceiptItemCorrections(String(ri.id)))
        );
        if (!active) return;

        const mergedCorrections = settledCorrections
          .filter((res): res is PromiseFulfilledResult<any[]> => res.status === 'fulfilled')
          .flatMap(res => res.value || []);
        setReceiptCorrectionsList(mergedCorrections);
      } catch {
        if (active) {
          setConfirmedReceiptDetail(null);
          setReceiptCorrectionsList([]);
        }
      } finally {
        if (active) setIsLoadingConfirmations(false);
      }
    }

    loadConfirmedDeliveryHistory();
    return () => {
      active = false;
    };
  }, [screen, selectedDeliveryId, deliveriesList, confirmedDeliveryIds, authState.isAuthenticated, authState.shopOwnerStatus, confirmationReload]);

  const handleSubmitNextCycleDemand = async () => {
    if (isSubmittingRequest) return;
    setIsSubmittingRequest(true);
    try {
      await PurchasingService.submitNextCycleDemand(selectedCycleProductIds.map(product_id => ({
        product_id, requested_quantity: productQuantities[product_id] ?? 1,
      })));
      setSelectedCycleProductIds([]);
      setProductQuantities({});
      setScreen('myRequests');
      Alert.alert('Demand sent', 'The Purchasing Officer will review your next-cycle request.');
    } catch (error) {
      Alert.alert('Could not send demand', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const prepareOfficialRequest = async (demand: NextCycleDemand) => {
    try {
      const cycles = await PurchasingService.getCycles();
      const cycle = cycles.find(row => Number(row.id) === Number(demand.purchasing_cycle_id) && isCycleOpen(row));
      if (!cycle) throw new Error('This purchasing cycle is no longer open. Refresh My Requests.');
      const products = await CatalogueService.getProducts();
      const availableIds = new Set(products.map(product => Number(product.id)));
      const items = demand.items.filter(item => availableIds.has(Number(item.product_id)));
      if (!items.length) throw new Error('These products are no longer available. Browse Products to select alternatives.');
      if (items.length !== demand.items.length) Alert.alert('Product unavailable', 'Review the products still available before submitting.');
      setPurchasingCycles(cycles.map(PurchasingService.adaptCycleToUi));
      setCatalogueProducts(products.map(CatalogueService.adaptProductToUi));
      setSelectedCycle(Number(cycle.id));
      setSelectedCycleProductIds(items.map(item => Number(item.product_id)));
      setProductQuantities(Object.fromEntries(items.map(item => [item.product_id, item.requested_quantity])));
      setEditingRequestId(null);
      setEditingRequestRef(null);
      setRequestNotes('');
      setScreen('selectQuantities');
    } catch (error) {
      Alert.alert('Could not prepare request', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleSubmitPurchaseRequest = async (saveAsDraft = false) => {
    if (authState.shopOwnerStatus !== 'OPERATIONAL' || !authState.assignedShopId) {
      Alert.alert('Unauthorized', 'Only operational shop owners can submit purchase requests.');
      return;
    }
    if (!selectedCycle) {
      Alert.alert('Selection Error', 'Please select a purchasing cycle.');
      return;
    }
    const selectedProducts = catalogueProducts
      .filter(p => selectedCycleProductIds.includes(p.id))
      .map(p => ({
        id: p.id,
        name: p.name,
        price: p.price,
        moq: 1,
        image: p.image,
      }));

    if (selectedProducts.length === 0) {
      Alert.alert(t.pur001, t.pur002);
      return;
    }

    const hasInvalid = selectedProducts.some(p => {
      const q = productQuantities[p.id] ?? 1;
      return !Number.isFinite(q) || q <= 0 || Math.round(q * 1000) <= 0;
    });
    if (hasInvalid) {
      Alert.alert(t.pur000, 'Please enter valid positive quantities for every selected product.');
      return;
    }

    const cycleObj = purchasingCycles.find(c => c.id === selectedCycle);
    if (!cycleObj || !isCycleOpen(cycleObj.backendCycle)) {
      Alert.alert(
        'Purchasing Cycle Closed',
        `New purchase requests can only be submitted when a purchasing cycle is OPEN. Current cycle status: ${cycleObj?.status || 'UNKNOWN'}.`
      );
      return;
    }

    setIsSubmittingRequest(true);
    try {
      const existingReqs = await PurchasingService.getCycleRequests(selectedCycle);
      let targetRequestId: number;
      let existingStatus = 'DRAFT';

      if (editingRequestId) {
        const current = existingReqs.find(r => r.id === editingRequestId) ?? existingReqs[0];
        if (!current) throw new Error('Purchase request no longer exists.');
        existingStatus = String(current.status).toUpperCase();
        if (!['DRAFT', 'SUBMITTED'].includes(existingStatus) || current.reviewed_by || current.locked_at) {
          throw new Error('This purchase request can no longer be edited.');
        }
        targetRequestId = current.id;
      } else if (existingReqs.length > 0) {
        const existing = existingReqs[0];
        existingStatus = String(existing.status).toUpperCase();
        if (!['DRAFT', 'SUBMITTED'].includes(existingStatus) || existing.reviewed_by || existing.locked_at) {
          Alert.alert(
            `Request Already ${existing.status}`,
            `Purchase request REQ-${existing.id} already exists for this cycle with status ${existing.status} and cannot be edited or resubmitted.`
          );
          await fetchRequestsData();
          setSelectedRequestRef(`REQ-${existing.id}`);
          void fetchRequestMeta(existing.id);
          setScreen('requestDetails');
          return;
        }
        targetRequestId = existing.id;
      } else {
        const draft = await PurchasingService.createDraftRequest(
          selectedCycle,
          authState.assignedShopId,
          requestNotes
        );
        targetRequestId = draft.id;
        existingStatus = 'DRAFT';
      }

      const itemsPayload = selectedProducts.map(p => ({
        product_id: p.id,
        requested_quantity: Math.round((productQuantities[p.id] ?? 1) * 1000) / 1000,
        remarks: requestNotes.trim() || undefined,
      }));
      await PurchasingService.replaceRequestItems(targetRequestId, itemsPayload, requestNotes);

      if (!saveAsDraft && existingStatus === 'DRAFT') {
        await PurchasingService.submitRequest(targetRequestId);
      }

      const ref = `REQ-${targetRequestId}`;
      setSelectedCycleProductIds([]);
      setProductQuantities({});
      setRequestNotes('');
      setEditingRequestId(null);
      setEditingRequestRef(null);
      await fetchRequestsData();

      if (saveAsDraft) {
        setSelectedRequestRef(ref);
        void fetchRequestMeta(targetRequestId);
        Alert.alert('Draft Saved', `${ref} was saved cleanly.`);
        setScreen('requestDetails');
      } else {
        setLastSubmittedRef(ref);
        setLastSubmittedCycleName(cycleObj.name || '');
        setScreen('submissionConfirmation');
      }
    } catch (err: any) {
      Alert.alert(
        saveAsDraft ? 'Save Failed' : 'Submission Failed',
        err?.message || 'Could not complete request. Please try again.'
      );
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handleEditExistingRequest = (reqObj: PurchaseRequest) => {
    setSelectedCycle(reqObj.cycleId);
    const ids = reqObj.items.map(i => i.productId).filter((id): id is number => typeof id === 'number');
    const qtys: Record<number, number> = {};
    for (const it of reqObj.items) {
      if (it.productId) qtys[it.productId] = it.quantity;
    }
    setSelectedCycleProductIds(ids);
    setProductQuantities(qtys);
    setRequestNotes(reqObj.notes || '');
    setEditingRequestId(reqObj.id ?? null);
    setEditingRequestRef(reqObj.reference);
    setScreen('cycleProducts');
  };

  const handleCancelPurchaseRequest = async (reqObj: PurchaseRequest) => {
    if (!reqObj.id) return;
    setIsRequestActionBusy(true);
    try {
      await PurchasingService.cancelRequest(reqObj.id);
      await Promise.all([fetchRequestsData(), fetchRequestMeta(reqObj.id)]);
      Alert.alert('Request Cancelled', `${reqObj.reference} has been cancelled.`);
    } catch (err: any) {
      Alert.alert('Cancellation Failed', err?.message || 'Could not cancel this purchase request.');
    } finally {
      setIsRequestActionBusy(false);
    }
  };

  const handleSubmitRequestChange = async (
    reqObj: PurchaseRequest,
    reason: string,
    updates: Array<{ request_item_id: number; requested_quantity: number }>
  ) => {
    if (!reqObj.id) return;
    setIsRequestActionBusy(true);
    try {
      await PurchasingService.submitChangeRequest(reqObj.id, {
        change_reason: reason,
        items: updates.map(u => ({
          action_type: 'UPDATE',
          request_item_id: u.request_item_id,
          requested_quantity: Math.round(u.requested_quantity * 1000) / 1000,
        })),
      });
      await Promise.all([fetchRequestsData(), fetchRequestMeta(reqObj.id)]);
      Alert.alert('Change Request Submitted', 'Your change request was sent to the Purchasing Officer.');
    } catch (err: any) {
      Alert.alert('Change Request Failed', err?.message || 'Could not submit change request.');
    } finally {
      setIsRequestActionBusy(false);
    }
  };

  const handleConfirmDelivery = async (
    deliveryId: string,
    itemQuantities?: Record<string, DeliveryItemQuantityInput>
  ) => {
    if (authState.shopOwnerStatus !== 'OPERATIONAL' || !authState.assignedShopId) {
      Alert.alert('Unauthorized', 'Only operational shop owners can confirm receipt.');
      return;
    }
    setIsConfirmingDelivery(true);
    try {
      const details = await OrderService.getShopDeliveryDetails(deliveryId);
      const items = (details.items || []).map(item => {
        const custom = itemQuantities?.[String(item.id)];
        return {
          delivery_batch_item_id: item.id,
          quantity_accepted: custom ? custom.accepted : (Number(item.quantity_dispatched) || 0),
          quantity_rejected: custom ? custom.rejected : 0,
          quantity_damaged: custom ? custom.damaged : 0,
        };
      });

      await OrderService.confirmDelivery(deliveryId, {
        shop_id: authState.assignedShopId,
        items,
      });

      setConfirmedDeliveryIds(prev => Array.from(new Set([...prev, deliveryId])));
      Alert.alert(
        'Receipt Confirmed',
        'Delivery receipt confirmed successfully! This receipt is recorded before Purchasing Officer invoice approval.'
      );
      await fetchDeliveriesData();
      setConfirmationReload(v => v + 1);
      setScreen('myDeliveries');
    } catch (err: any) {
      Alert.alert('Confirmation Failed', err?.message || 'Could not confirm delivery receipt.');
    } finally {
      setIsConfirmingDelivery(false);
    }
  };

  const handleSubmitShopPayment = async (input: SubmitShopPaymentInput) => {
    if (authState.shopOwnerStatus !== 'OPERATIONAL' || !authState.assignedShopId) {
      Alert.alert('Unauthorized', 'Only operational shop owners can submit payments.');
      return;
    }
    setIsSubmittingPayment(true);
    try {
      await PaymentService.submitShopPayment(input);
      Alert.alert(
        'Payment Submitted',
        'Your payment evidence has been submitted for Finance Officer verification.'
      );
      await fetchPaymentsData();
    } catch (err: any) {
      Alert.alert('Submission Failed', err?.message || 'Could not submit shop payment.');
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleSubmitReceiptCorrection = async (
    deliveryId: string,
    payload: {
      batchItemId: string;
      correctedAccepted: number;
      correctedRejected: number;
      reason: string;
    }
  ) => {
    if (authState.shopOwnerStatus !== 'OPERATIONAL' || !authState.assignedShopId) {
      Alert.alert('Unauthorized', 'Only operational shop owners can submit receipt corrections.');
      return;
    }
    setIsSubmittingCorrection(true);
    try {
      const confirmations = await OrderService.getDeliveryConfirmations(deliveryId);
      const receipts = Array.isArray(confirmations)
        ? confirmations
        : confirmations
        ? [confirmations]
        : [];
      const allReceiptItems = receipts.flatMap(r => r.items || []);
      const matchingReceiptItems = allReceiptItems.filter(
        item => String(item.delivery_batch_item_id) === payload.batchItemId
      );

      if (matchingReceiptItems.length !== 1) {
        Alert.alert(
          'Receipt Item Unavailable',
          'The selected delivery item could not be matched to a single confirmed receipt item.'
        );
        return;
      }

      await OrderService.submitCorrection(String(matchingReceiptItems[0].id), {
        corrected_accepted_quantity: payload.correctedAccepted.toFixed(3),
        corrected_rejected_quantity: payload.correctedRejected.toFixed(3),
        correction_reason: payload.reason,
      });

      Alert.alert(
        'Correction Submitted',
        'Your receipt correction request has been submitted for verification.'
      );
      await fetchDeliveriesData();
      setConfirmationReload(v => v + 1);
      setScreen('deliveryDetails');
    } catch (err: any) {
      Alert.alert('Correction Failed', err?.message || 'Could not submit receipt correction.');
    } finally {
      setIsSubmittingCorrection(false);
    }
  };

  const Logo = ({ small = false }: { small?: boolean }) => (
    <View style={styles.logoContainer}>
      <Image source={require('./assets/images/buylink-logo.png')} style={{ width: small ? 110 : 154, height: small ? 86 : 120 }} resizeMode="contain" accessibilityLabel="BuyLink" />
      {!small && (
        <Text style={styles.tagline}>Cooperative Retail Purchasing</Text>
      )}
    </View>
  );

  const LanguageButton = () => (
    <TouchableOpacity
      style={styles.languageButton}
      onPress={() => setLanguageModal(true)}
    >
      <Text style={styles.languageButtonText}>
        ◎  {language === 'en' ? 'English' : language === 'ta' ? 'தமிழ்' : 'සිංහල'}  ⌄
      </Text>
    </TouchableOpacity>
  );

  const PrimaryButton = ({
    title,
    onPress,
    disabled = false,
  }: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <TouchableOpacity
      style={[styles.primaryButton, disabled && { opacity: 0.6 }]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={styles.primaryButtonText}>{title}  →</Text>
    </TouchableOpacity>
  );



  const BottomDecoration = () => (
    <View style={styles.bottomDecoration}>
      <View style={styles.cityRow}>
        <Text style={styles.cityIcon}>🏬  🏪  🏢  🏬  🏪</Text>
      </View>
      <View style={styles.wave} />
    </View>
  );

  const renderSplash = () => (
    <SafeAreaView style={styles.splashContainer}>
      <StatusBar barStyle="dark-content" />
      <View style={{ height: 6, backgroundColor: C.navy, width: '100%' }} />
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }}>
        <Logo />
        <ActivityIndicator
          size="small"
          color={C.teal}
          style={{ marginTop: 8 }}
          accessibilityLabel="Initializing BuyLink"
        />
      </View>
      <Image
        source={require('./assets/images/buylink-splash-city.png')}
        style={{ width: '100%', height: '28%', flexShrink: 0 }}
        resizeMode="cover"
        accessible={false}
      />
    </SafeAreaView>
  );


const renderLogin = () => (
  <LoginScreen
    styles={styles}
    t={t}
    email={email}
    setEmail={setEmail}
    password={password}
    setPassword={setPassword}
    showPassword={showPassword}
    setShowPassword={setShowPassword}
    rememberMe={rememberMe}
    setRememberMe={setRememberMe}
    handleLogin={handleLogin}
    isLoggingIn={isLoggingIn}
    onForgot={() => setScreen('forgot')}
    onContact={() => { setContactBack('login'); setScreen('contact'); }}
    Logo={Logo}
    InputField={InputField}
    PrimaryButton={PrimaryButton}
    LanguageButton={LanguageButton}
    BottomDecoration={BottomDecoration}
  />
);


  const productList = catalogueProducts;
  const cycleProductList = catalogueProducts.map(p => ({
    id: p.id,
    name: p.name,
    price: p.price,
    moq: 1,
    image: p.image,
    unitCode: p.unitCode,
    code: p.code,
  }));
  const purchasingCycleList = purchasingCycles;
  const demoOrders = ordersList;
  const demoDeliveries = deliveriesList;
  const samplePayments = paymentsList;


  const openGeneralDeliveries = (source: Screen = 'myPurchaseOrders') => {
    setDeliveryOrderFilter(null);
    setSelectedDeliveryId('');
    setDeliveryListBack(source);
    setScreen('myDeliveries');
  };

  const openGeneralPaymentHistory = () => {
    setPaymentOrderFilter(null);
    setSelectedPaymentId('');
    setPaymentFilter('All');
    setPaymentInstructionsOpen(false);
    setPaymentHistoryBack('dashboard');
    setScreen('paymentHistory');
  };

  const openDeliveryPaymentInformation = (source: Screen) => {
    // For an issue, resolve the delivery from the issue itself, not a stale selection.
    const issue = source === 'deliveryIssueDetails'
      ? deliveryIssueReports.find(item => item.id === selectedDeliveryIssueId)
      : undefined;
    const deliveryId = source === 'deliveryIssueDetails'
      ? issue?.deliveryId
      : selectedDeliveryId;
    const delivery = deliveryId
      ? demoDeliveries.find(item => item.id === deliveryId)
      : undefined;
    if (delivery?.purchaseOrderId == null) {
      Alert.alert(t.paymentUi1, t.catUnavailable);
      return;
    }
    setPaymentOrderFilter(String(delivery.purchaseOrderId));
    setSelectedPaymentId('');
    setPaymentFilter('All');
    setPaymentInstructionsOpen(false);
    setPaymentInformationBack(source);
    setPaymentHistoryBack('paymentInformation');
    setScreen('paymentInformation');
  };

  const openPaymentHistory = () => {
    setSelectedPaymentId('');
    setPaymentFilter('All');
    setPaymentHistoryBack('paymentInformation');
    setScreen('paymentHistory');
    void fetchPaymentsData();
  };

  const openPaymentInformationFromHistory = () => {
    setPaymentInstructionsOpen(false);
    if (paymentHistoryBack !== 'paymentInformation') {
      setPaymentInformationBack('paymentHistory');
    }
    setScreen('paymentInformation');
    void fetchPaymentsData();
  };

  const openRelatedPurchaseOrder = (orderId: string, source: Screen) => {
    if (typeof orderId !== 'string' || !orderId.trim() ||
        !demoOrders.some(order => order.id === orderId)) {
      Alert.alert(t.orderDetails, t.orderMissing);
      return;
    }
    setSelectedOrderId(orderId);
    setPurchaseOrderBack(source);
    setScreen('purchaseOrderDetails');
  };

  const navigateFromDashboard = (target: Screen) => {
    if (target === 'myDeliveries') {
      openGeneralDeliveries('dashboard');
    } else if (target === 'paymentHistory') {
      openGeneralPaymentHistory();
    } else {
      setScreen(target);
    }
  };

  const navigateFromDelivery = (target: Screen, source: Screen) => {
    if (target === 'paymentInformation') {
      openDeliveryPaymentInformation(source);
    } else {
      setScreen(target);
    }
  };

  const renderFlowHeader = (title: string, back: Screen) => (
    <View style={styles.cycleHeader}>
      <TouchableOpacity style={styles.cycleBackButton} onPress={() => {
        if (screen === 'myDeliveries' && deliveryOrderFilter !== null) {
          setSelectedOrderId(deliveryOrderFilter);
          setScreen('purchaseOrderDetails');
        } else if (screen === 'myDeliveries') {
          setScreen(deliveryListBack);
        } else {
          setScreen(back);
        }
      }}>
        <Text style={styles.cycleBackArrow}>‹</Text>
      </TouchableOpacity>
      <Text style={styles.cycleHeaderTitle}>{title}</Text>
      <View style={{ width: 35 }} />
    </View>
  );

  // SO-21–SO-24: demonstration data only; replace with backend quotations.
  const demoQuotations: {id:string;supplier:string;product:string;unitPrice:number;unit:string;validity:string;status:string}[] = [];

  // SO-26–28: UI-only example. No voting or approval decisions are submitted.
  const demoApprovals: {id:string;cycle:string;supplier:string;product:string;price:number;status:string}[] = [];

  useEffect(() => {
    if (screen !== 'notifications' || !authState.token) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setNotificationsLoading(true);
        setNotificationsError(false);
        return NotificationService.list(notificationOffset);
      })
      .then(result => {
        if (!active || !result) return;
        const { items, total } = result;
        setNotifications(items);
        setNotificationTotal(total);
        setReadNotificationIds(items.filter(item => item.read).map(item => item.id));
      })
      .catch(() => {
        if (active) setNotificationsError(true);
      })
      .finally(() => {
        if (active) setNotificationsLoading(false);
      });
    return () => { active = false; };
  }, [screen, authState.token, notificationOffset, notificationReload]);

  useEffect(() => {
    if (screen !== 'notificationDetails' || !authState.token || !selectedNotificationId ||
        readNotificationIds.includes(selectedNotificationId)) return;
    let active = true;
    NotificationService.markRead(selectedNotificationId).then(() => {
      if (active) setReadNotificationIds(previous => [...previous, selectedNotificationId]);
    }).catch(() => {
      if (active) Alert.alert('Read status unavailable', 'The server could not mark this notification as read.');
    });
    return () => { active = false; };
  }, [screen, authState.token, selectedNotificationId, readNotificationIds]);






  return (
    <SafeAreaView style={styles.appRoot}>
      <StatusBar barStyle="dark-content" />
      <>
        <Image source={require('./assets/images/buylink-header-wave.png')} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: (Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0) + 28 }} resizeMode="stretch" accessible={false} />
        <View style={{ height: 28, flexShrink: 0 }} />
      </>

      {screen === 'splash' && renderSplash()}
      {screen === 'login' && renderLogin()}
      {screen === 'pendingAssignment' && (
        <PendingAssignmentScreen
          t={t}
          styles={styles}
          userName={authState.user?.full_name}
          userEmail={authState.user?.email}
          onRefresh={checkAssignmentStatus}
          onLogout={handleLogout}
          isChecking={isCheckingAssignment}
        />
      )}
      {__DEV__ && screen === 'login' && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t.previewAccessibility}
          onPress={() => { setPreviewMode(true); setScreen('dashboard'); }}
          style={{ position: 'absolute', bottom: 48, alignSelf: 'center', backgroundColor: '#063B60', borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12, zIndex: 50, elevation: 5 }}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.previewLabel}</Text>
        </TouchableOpacity>
      )}
      {screen === 'forgot' && (<ForgotPasswordScreen styles={styles} t={t} Logo={Logo} InputField={InputField} PrimaryButton={PrimaryButton} BottomDecoration={BottomDecoration} onBack={() => setScreen('login')} email={email} setEmail={setEmail} handleForgotPassword={handleForgotPassword} />)}
      {screen === 'reset' && (<ResetPasswordScreen styles={styles} t={t} Logo={Logo} InputField={InputField} PrimaryButton={PrimaryButton} BottomDecoration={BottomDecoration} onBack={() => setScreen('login')} newPassword={newPassword} setNewPassword={setNewPassword} showNewPassword={showNewPassword} setShowNewPassword={setShowNewPassword} confirmPassword={confirmPassword} setConfirmPassword={setConfirmPassword} showConfirmPassword={showConfirmPassword} setShowConfirmPassword={setShowConfirmPassword} handleResetPassword={handleResetPassword} />)}
      {screen === 'contact' && (<ContactScreen styles={styles} t={t} Logo={Logo} PrimaryButton={PrimaryButton} onBack={() => setScreen(contactBack)} onPhone={openPhone} onEmail={openEmail} supportMessage={supportMessage} setSupportMessage={setSupportMessage} handleSupport={handleSupport} associationPhone={shopProfile?.association?.phone ?? null} associationEmail={shopProfile?.association?.email ?? null} />)}
      {screen === 'dashboard' && <DashboardScreen t={t} styles={styles} setScreen={navigateFromDashboard} setSelectedCycleProductIds={setSelectedCycleProductIds} isAuthenticated={authState.isAuthenticated} shopOwnerStatus={authState.shopOwnerStatus} assignedShopId={authState.assignedShopId} shopName={shopProfile?.shop?.shop_name ?? null} ordersCount={ordersList.length} requestsCount={myRequests.length} deliveriesCount={deliveriesList.length} />}
      {screen === 'profile' && <ProfileScreen t={t} styles={styles} setScreen={setScreen} renderBottomNavigation={renderBottomNavigation} setSelectedCycleProductIds={setSelectedCycleProductIds} profileName={profileName} profileEmail={profileEmail} profilePhone={profilePhone} profilePassword={profilePassword} showProfilePassword={showProfilePassword} setProfileName={setProfileName} setProfileEmail={setProfileEmail} setProfilePhone={setProfilePhone} setProfilePassword={setProfilePassword} setShowProfilePassword={setShowProfilePassword} onLogout={handleLogout} roleName={authState.user?.roles?.[0]?.name ?? null} memberSince={authState.user?.created_at ? new Date(authState.user.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : null} />}
      {screen === 'editProfile' && <EditProfileScreen t={t} styles={styles} setScreen={setScreen} renderBottomNavigation={renderBottomNavigation} setSelectedCycleProductIds={setSelectedCycleProductIds} profileName={profileName} profileEmail={profileEmail} profilePhone={profilePhone} profilePassword={profilePassword} showProfilePassword={showProfilePassword} setProfileName={setProfileName} setProfileEmail={setProfileEmail} setProfilePhone={setProfilePhone} setProfilePassword={setProfilePassword} setShowProfilePassword={setShowProfilePassword} />}
      {screen === 'shopDetails' && <ShopDetailsScreen t={t} styles={styles} setScreen={setScreen} renderBottomNavigation={renderBottomNavigation} setSelectedCycleProductIds={setSelectedCycleProductIds} profileName={profileName} profileEmail={profileEmail} profilePhone={profilePhone} profilePassword={profilePassword} showProfilePassword={showProfilePassword} setProfileName={setProfileName} setProfileEmail={setProfileEmail} setProfilePhone={setProfilePhone} setProfilePassword={setProfilePassword} setShowProfilePassword={setShowProfilePassword} assignedShopId={authState.assignedShopId} shopOwnerStatus={authState.shopOwnerStatus} shopProfile={shopProfile} />}
      {screen === 'products' && (
        <ProductCatalogueScreen
          t={t}
          styles={styles}
          products={productList}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          productSearch={productSearch}
          setProductSearch={setProductSearch}
          onBack={() => setScreen('dashboard')}
          onNotifications={() => setScreen('notifications')}
          onOpenProduct={(product) => { setSelectedProduct(product); setProductQuantity(1); setScreen('productDetails'); }}
          bottomNavigation={renderBottomNavigation('products')}
          availableCategories={catalogueCategories}
          onRefresh={() => {
            setProductSearch('');
            setSelectedCategory('All');
            void fetchCatalogueData({ force: true });
          }}
          isLoading={isLoadingCatalogue}
          loadError={catalogueLoadError}
        />
      )}
      {screen === 'productDetails' && (
        <ProductDetailsScreen
          t={t}
          styles={styles}
          selectedProduct={selectedProduct}
          productQuantity={productQuantity}
          setProductQuantity={setProductQuantity}
          onBack={() => setScreen('products')}
          onAddToRequest={(product, quantity) => {
            const openCycle = purchasingCycles.find(c => isCycleOpen(c.backendCycle));
            const cycleId = openCycle?.id ?? 0;
            setSelectedCycle(cycleId);
            setEditingRequestId(null);
            setEditingRequestRef(null);
            if (selectedCycle !== cycleId) setRequestNotes('');
            setSelectedCycleProductIds(prev =>
              selectedCycle !== cycleId ? [product.id]
                : prev.includes(product.id) ? prev : [...prev, product.id]
            );
            setProductQuantities(prev => ({
              ...(selectedCycle === cycleId ? prev : {}),
              [product.id]: quantity,
            }));
            setScreen('selectQuantities');
          }}
          bottomNavigation={renderBottomNavigation('products')}
        />
      )}
      {screen === 'purchasingCycles' && (
        <PurchasingCyclesScreen
          t={t}
          styles={styles}
          purchasingCycleList={purchasingCycleList}
          onBack={() => setScreen('dashboard')}
          onSelectCycle={(id) => {
            if (selectedCycle !== id) {
              setSelectedCycleProductIds([]);
              setProductQuantities({});
              setRequestNotes('');
              setEditingRequestId(null);
              setEditingRequestRef(null);
            }
            setSelectedCycle(id);
            setScreen('cycleDetails');
          }}
          bottomNavigation={renderBottomNavigation('purchasingCycles')}
          onRefresh={fetchPurchasingData}
          isLoading={isLoadingCycles}
          loadError={cyclesLoadError}
        />
      )}
      {screen === 'cycleDetails' && (
        <CycleDetailsScreen
          t={t}
          styles={styles}
          purchasingCycleList={purchasingCycleList}
          selectedCycle={selectedCycle}
          existingRequest={myRequests.find(r => r.cycleId === selectedCycle) ?? null}
          onOpenExistingRequest={(reference) => {
            const match = myRequests.find(r => r.reference === reference);
            setSelectedRequestRef(reference);
            if (match?.id) void fetchRequestMeta(match.id);
            setScreen('requestDetails');
          }}
          onBack={() => setScreen('purchasingCycles')}
          onViewProducts={() => {
            setEditingRequestId(null);
            setEditingRequestRef(null);
            setScreen('cycleProducts');
          }}
          bottomNavigation={renderBottomNavigation('purchasingCycles')}
        />
      )}
      {screen === 'cycleProducts' && <CycleProductsScreen t={t} styles={styles} purchasingCycleList={purchasingCycleList} cycleProductList={cycleProductList} selectedCycle={selectedCycle} selectedCycleProductIds={selectedCycleProductIds} setSelectedCycleProductIds={setSelectedCycleProductIds} onBack={() => setScreen('cycleDetails')} onNext={() => setScreen('selectQuantities')} bottomNavigation={renderBottomNavigation('purchasingCycles')} />}
      {screen === 'selectQuantities' && <SelectQuantitiesScreen t={t} styles={styles} purchasingCycleList={purchasingCycleList} cycleProductList={cycleProductList} selectedCycle={selectedCycle} selectedCycleProductIds={selectedCycleProductIds} productQuantities={productQuantities} setProductQuantities={setProductQuantities} isDemand={selectedCycle === 0} isSubmitting={isSubmittingRequest} onBack={() => setScreen(selectedCycle ? 'cycleProducts' : 'products')} onNext={() => selectedCycle ? setScreen('reviewRequest') : void handleSubmitNextCycleDemand()} bottomNavigation={renderBottomNavigation('purchasingCycles')} />}
      {screen === 'reviewRequest' && (
        <ReviewRequestScreen
          t={t}
          styles={styles}
          purchasingCycleList={purchasingCycleList}
          cycleProductList={cycleProductList}
          selectedCycleProductIds={selectedCycleProductIds}
          productQuantities={productQuantities}
          selectedCycle={selectedCycle}
          requestNotes={requestNotes}
          setRequestNotes={setRequestNotes}
          onBack={() => setScreen('selectQuantities')}
          renderBottomNavigation={renderBottomNavigation}
          onSaveDraft={() => handleSubmitPurchaseRequest(true)}
          onSubmitRequest={() => handleSubmitPurchaseRequest(false)}
          isSubmitting={isSubmittingRequest}
          editingRequestRef={editingRequestRef}
        />
      )}
      {screen === 'submissionConfirmation' && (
        <SubmissionConfirmationScreen
          t={t}
          styles={styles}
          submittedRequestRef={lastSubmittedRef}
          submittedCycleName={lastSubmittedCycleName}
          onRequests={() => setScreen('myRequests')}
          onDashboard={() => setScreen('dashboard')}
        />
      )}
      {screen === 'myRequests' && (
        <MyRequestsScreen
          t={t}
          styles={styles}
          myRequests={myRequests}
          onBack={() => setScreen('dashboard')}
          onBrowseCycles={() => setScreen('purchasingCycles')}
          onUseDemand={prepareOfficialRequest}
          onOpenRequest={(reference) => {
            const match = myRequests.find(r => r.reference === reference);
            setSelectedRequestRef(reference);
            if (match?.id) void fetchRequestMeta(match.id);
            setScreen('requestDetails');
          }}
          bottomNavigation={renderBottomNavigation('purchasingCycles')}
          onRefresh={fetchRequestsData}
          isLoading={isLoadingRequests}
          loadError={requestsLoadError}
        />
      )}
      {screen === 'requestDetails' && (() => {
        const activeReq = myRequests.find(r => r.reference === selectedRequestRef);
        const activeCycle = activeReq ? purchasingCycles.find(c => c.id === activeReq.cycleId) : undefined;
        return (
          <RequestDetailsScreen
            t={t}
            styles={styles}
            myRequests={myRequests}
            selectedRequestRef={selectedRequestRef}
            cycleStatus={activeCycle?.status}
            requestHistory={selectedRequestHistory}
            changeRequests={selectedRequestChanges.length > 0 ? selectedRequestChanges : (activeReq?.changeRequests || [])}
            isLoadingMeta={isLoadingRequestMeta}
            isActionBusy={isRequestActionBusy}
            onBack={() => setScreen('myRequests')}
            onEditRequest={handleEditExistingRequest}
            onCancelRequest={handleCancelPurchaseRequest}
            onSubmitChangeRequest={handleSubmitRequestChange}
            onConsolidatedDemand={() => {
              if (activeReq?.cycleId) {
                void fetchCycleConsolidation(activeReq.cycleId);
              }
              setScreen('consolidatedDemand');
            }}
            bottomNavigation={renderBottomNavigation('purchasingCycles')}
          />
        );
      })()}
      {screen === 'consolidatedDemand' && (
        <ConsolidatedDemandScreen
          t={t}
          styles={styles}
          myRequests={myRequests}
          selectedRequestRef={selectedRequestRef}
          consolidationRuns={consolidationRuns}
          isLoadingConsolidation={isLoadingConsolidation}
          consolidationError={consolidationError}
          onBack={() => setScreen('requestDetails')}
          onMoqStatus={() => {
            const reqObj = myRequests.find(r => r.reference === selectedRequestRef);
            if (reqObj?.cycleId && consolidationRuns.length === 0) {
              void fetchCycleConsolidation(reqObj.cycleId);
            }
            setScreen('moqStatus');
          }}
          bottomNavigation={renderBottomNavigation('purchasingCycles')}
        />
      )}
      {screen === 'moqStatus' && (
        <MoqStatusScreen
          t={t}
          styles={styles}
          myRequests={myRequests}
          selectedRequestRef={selectedRequestRef}
          consolidationRuns={consolidationRuns}
          isLoadingConsolidation={isLoadingConsolidation}
          consolidationError={consolidationError}
          onBack={() => setScreen('consolidatedDemand')}
          onQuotations={() => setScreen('quotations')}
          onMyRequests={() => setScreen('myRequests')}
          bottomNavigation={renderBottomNavigation('purchasingCycles')}
        />
      )}
      {screen === 'quotations' && <SupplierQuotationsScreen t={t} styles={styles} quotations={demoQuotations} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} onOpenQuotation={(id) => { setSelectedQuotationId(id); setScreen('quotationDetails'); }} onMyQuestions={() => setScreen('myQuestions')} />}
      {screen === 'quotationDetails' && <QuotationDetailsScreen t={t} styles={styles} quotations={demoQuotations} selectedQuotationId={selectedQuotationId} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} onRaiseQuestion={() => { setQuestionText(''); setQuestionCategory('Question'); setScreen('raiseQuestion'); }} onMyQuestions={() => setScreen('myQuestions')} />}
      {screen === 'raiseQuestion' && <RaiseQuestionScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} selectedQuotationId={selectedQuotationId} questionCategory={questionCategory} setQuestionCategory={setQuestionCategory} questionText={questionText} setQuestionText={setQuestionText} />}
      {screen === 'myQuestions' && <MyQuestionsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} submittedQuestions={submittedQuestions} setSelectedQuestionId={setSelectedQuestionId} onNavigate={setScreen} />}
      {screen === 'questionDetails' && <QuestionDetailsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} submittedQuestions={submittedQuestions} selectedQuestionId={selectedQuestionId} setScreen={setScreen} />}
      {screen === 'collectiveApproval' && <CollectiveApprovalScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} demoApprovals={demoApprovals} setSelectedApprovalId={setSelectedApprovalId} setScreen={setScreen} />}
      {screen === 'approvalDetails' && <ApprovalDetailsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} demoApprovals={demoApprovals} selectedApprovalId={selectedApprovalId} setScreen={setScreen} />}
      {screen === 'approvalResult' && <ApprovalResultScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} demoApprovals={demoApprovals} selectedApprovalId={selectedApprovalId} setScreen={setScreen} />}
      {screen === 'myPurchaseOrders' && (
  <MyPurchaseOrdersScreen
    t={t}
    styles={styles}
    renderFlowHeader={renderFlowHeader}
    renderBottomNavigation={renderBottomNavigation}
    demoOrders={demoOrders}
    setSelectedOrderId={(id: string) => {
      setSelectedOrderId(id);
      setPurchaseOrderBack('myPurchaseOrders');
      const match = demoOrders.find(o => o.id === id);
      if (match?.purchaseOrderId) {
        void fetchOrderDetail(match.purchaseOrderId, id);
      }
    }}
    setScreen={setScreen}
    selectedOrderId={selectedOrderId}
    onViewAllDeliveries={() => openGeneralDeliveries()}
    onRefresh={fetchOrdersData}
    isLoading={isLoadingOrders}
    loadError={ordersLoadError}
  />
)}
      {screen === 'purchaseOrderDetails' && (
  <PurchaseOrderDetailsScreen
    t={t}
    styles={styles}
    renderFlowHeader={renderFlowHeader}
    renderBottomNavigation={renderBottomNavigation}
    demoOrders={demoOrders}
    detailedOrder={selectedOrderDetail}
    isLoadingDetail={isLoadingOrderDetail}
    detailError={orderDetailError}
    onRetryDetail={() => {
      const match = demoOrders.find(o => o.id === selectedOrderId);
      if (match?.purchaseOrderId) void fetchOrderDetail(match.purchaseOrderId, selectedOrderId);
    }}
    setSelectedOrderId={setSelectedOrderId}
    setScreen={setScreen}
    selectedOrderId={selectedOrderId}
    backScreen={purchaseOrderBack}
    onViewRelatedDeliveries={(orderId: string) => {
      setDeliveryOrderFilter(orderId);
      setSelectedDeliveryId('');
      setScreen('myDeliveries');
    }}
  />
)}
      {screen === 'myDeliveries' && (
  <MyDeliveriesScreen
    t={t}
    styles={styles}
    renderFlowHeader={renderFlowHeader}
    renderBottomNavigation={renderBottomNavigation}
    demoDeliveries={demoDeliveries}
    setSelectedDeliveryId={setSelectedDeliveryId}
    setScreen={setScreen}
    selectedDeliveryId={selectedDeliveryId}
    confirmedDeliveryIds={confirmedDeliveryIds}
    issueType={issueType}
    setIssueType={setIssueType}
    issueSelectedProducts={issueSelectedProducts}
    setIssueSelectedProducts={setIssueSelectedProducts}
    issueDescription={issueDescription}
    setIssueDescription={setIssueDescription}
    setDeliveryIssueReports={setDeliveryIssueReports}
    setSelectedDeliveryIssueId={setSelectedDeliveryIssueId}
    selectedDeliveryIssueId={selectedDeliveryIssueId}
    deliveryIssueReports={deliveryIssueReports}
    deliveryOrderFilter={deliveryOrderFilter}
    onClearOrderFilter={() => setDeliveryOrderFilter(null)}
    isLoading={isLoadingDeliveries}
    loadError={deliveryLoadError}
    detailsUnavailable={deliveryDetailsUnavailable}
    onRetry={fetchDeliveriesData}
    onRefresh={() => {
      setDeliveryOrderFilter(null);
      fetchDeliveriesData();
    }}
  />
)}
      {screen === 'deliveryDetails' && (
        <DeliveryDetailsScreen
          t={t}
          styles={styles}
          renderFlowHeader={renderFlowHeader}
          renderBottomNavigation={renderBottomNavigation}
          demoDeliveries={demoDeliveries}
          setSelectedDeliveryId={setSelectedDeliveryId}
          setScreen={(target: Screen) => navigateFromDelivery(target, 'deliveryDetails')}
          selectedDeliveryId={selectedDeliveryId}
          confirmedDeliveryIds={confirmedDeliveryIds}
          issueType={issueType}
          setIssueType={setIssueType}
          issueSelectedProducts={issueSelectedProducts}
          setIssueSelectedProducts={setIssueSelectedProducts}
          issueDescription={issueDescription}
          setIssueDescription={setIssueDescription}
          setDeliveryIssueReports={setDeliveryIssueReports}
          setSelectedDeliveryIssueId={setSelectedDeliveryIssueId}
          selectedDeliveryIssueId={selectedDeliveryIssueId}
          deliveryIssueReports={deliveryIssueReports}
          confirmedReceipt={confirmedReceiptDetail}
          receiptCorrections={receiptCorrectionsList}
          isLoadingConfirmations={isLoadingConfirmations}
        />
      )}
      {screen === 'confirmDelivery' && (
        <ConfirmDeliveryScreen
          t={t}
          styles={styles}
          renderFlowHeader={renderFlowHeader}
          renderBottomNavigation={renderBottomNavigation}
          demoDeliveries={demoDeliveries}
          setSelectedDeliveryId={setSelectedDeliveryId}
          setScreen={(target: Screen) => navigateFromDelivery(target, 'confirmDelivery')}
          selectedDeliveryId={selectedDeliveryId}
          confirmedDeliveryIds={confirmedDeliveryIds}
          issueType={issueType}
          setIssueType={setIssueType}
          issueSelectedProducts={issueSelectedProducts}
          setIssueSelectedProducts={setIssueSelectedProducts}
          issueDescription={issueDescription}
          setIssueDescription={setIssueDescription}
          setDeliveryIssueReports={setDeliveryIssueReports}
          setSelectedDeliveryIssueId={setSelectedDeliveryIssueId}
          selectedDeliveryIssueId={selectedDeliveryIssueId}
          deliveryIssueReports={deliveryIssueReports}
          confirmedReceipt={confirmedReceiptDetail}
          onConfirmReceipt={handleConfirmDelivery}
          isConfirming={isConfirmingDelivery}
        />
      )}
      {screen === 'reportDeliveryIssue' && (
        <ReportDeliveryIssueScreen
          t={t}
          styles={styles}
          renderFlowHeader={renderFlowHeader}
          renderBottomNavigation={renderBottomNavigation}
          demoDeliveries={demoDeliveries}
          setSelectedDeliveryId={setSelectedDeliveryId}
          setScreen={setScreen}
          selectedDeliveryId={selectedDeliveryId}
          confirmedDeliveryIds={confirmedDeliveryIds}
          issueType={issueType}
          setIssueType={setIssueType}
          issueSelectedProducts={issueSelectedProducts}
          setIssueSelectedProducts={setIssueSelectedProducts}
          issueDescription={issueDescription}
          setIssueDescription={setIssueDescription}
          setDeliveryIssueReports={setDeliveryIssueReports}
          setSelectedDeliveryIssueId={setSelectedDeliveryIssueId}
          selectedDeliveryIssueId={selectedDeliveryIssueId}
          deliveryIssueReports={deliveryIssueReports}
          confirmedReceipt={confirmedReceiptDetail}
          onSubmitCorrection={handleSubmitReceiptCorrection}
          isSubmittingCorrection={isSubmittingCorrection}
        />
      )}
      {screen === 'deliveryIssueDetails' && <DeliveryIssueDetailsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} demoDeliveries={demoDeliveries} setSelectedDeliveryId={setSelectedDeliveryId} setScreen={(target: Screen) => navigateFromDelivery(target, 'deliveryIssueDetails')} selectedDeliveryId={selectedDeliveryId} confirmedDeliveryIds={confirmedDeliveryIds} issueType={issueType} setIssueType={setIssueType} issueSelectedProducts={issueSelectedProducts} setIssueSelectedProducts={setIssueSelectedProducts} issueDescription={issueDescription} setIssueDescription={setIssueDescription} setDeliveryIssueReports={setDeliveryIssueReports} setSelectedDeliveryIssueId={setSelectedDeliveryIssueId} selectedDeliveryIssueId={selectedDeliveryIssueId} deliveryIssueReports={deliveryIssueReports} />}
      {screen === 'paymentInformation' && (
        <PaymentInformationScreen
          t={t}
          styles={styles}
          renderFlowHeader={renderFlowHeader}
          renderBottomNavigation={renderBottomNavigation}
          setScreen={(target: Screen) => { if (target === 'contact') setContactBack('paymentInformation'); setScreen(target); }}
          paymentInstructionsOpen={paymentInstructionsOpen}
          setPaymentInstructionsOpen={setPaymentInstructionsOpen}
          paymentOrderFilter={paymentOrderFilter}
          onClearOrderFilter={() => setPaymentOrderFilter(null)}
          backScreen={paymentInformationBack}
          onViewPaymentHistory={openPaymentHistory}
          obligations={obligationsList}
          financialSummary={financialSummary}
          payments={samplePayments}
          isLoadingPayments={isLoadingPayments}
          obligationsLoadError={obligationsLoadError}
          paymentLoadError={paymentLoadError}
          summaryLoadError={summaryLoadError}
          onRetry={fetchPaymentsData}
          onRefresh={() => {
            setPaymentOrderFilter(null);
            fetchPaymentsData();
          }}
          onSubmitPayment={handleSubmitShopPayment}
          isSubmittingPayment={isSubmittingPayment}
          canReadAdvances={authState.shopOwnerStatus === 'OPERATIONAL' &&
            Boolean(authState.user?.permissions.some(permission => permission.code === 'shop.payments.read'))}
          canSubmitAdvance={Boolean(authState.user?.permissions.some(permission => permission.code === 'shop.payments.submit'))}
        />
      )}
      {screen === 'paymentHistory' && (
        <PaymentHistoryScreen
          t={t}
          styles={styles}
          renderFlowHeader={renderFlowHeader}
          renderBottomNavigation={renderBottomNavigation}
          setScreen={setScreen}
          samplePayments={samplePayments}
          paymentFilter={paymentFilter}
          setPaymentFilter={setPaymentFilter}
          setSelectedPaymentId={setSelectedPaymentId}
          paymentOrderFilter={paymentOrderFilter}
          onClearOrderFilter={() => setPaymentOrderFilter(null)}
          backScreen={paymentHistoryBack}
          isLoading={isLoadingPayments}
          loadError={paymentLoadError}
          onRetry={fetchPaymentsData}
          onRefresh={() => {
            setPaymentFilter('All');
            setPaymentOrderFilter(null);
            fetchPaymentsData();
          }}
          onOpenPaymentInformation={openPaymentInformationFromHistory}
        />
      )}
      {screen === 'paymentDetails' && <PaymentDetailsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} setScreen={setScreen} samplePayments={samplePayments} selectedPaymentId={selectedPaymentId} setSelectedOrderId={setSelectedOrderId} paymentOrderFilter={paymentOrderFilter} onOpenRelatedOrder={(purchaseOrderId: string) => {
        const order = ordersList.find(item => item.purchaseOrderId === purchaseOrderId);
        openRelatedPurchaseOrder(order?.id ?? '', 'paymentDetails');
      }} />}
      {screen === 'notifications' && <NotificationsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} setScreen={setScreen} sampleNotifications={notifications} notificationFilter={notificationFilter} setNotificationFilter={setNotificationFilter} setSelectedNotificationId={setSelectedNotificationId} readNotificationIds={readNotificationIds}
        loading={notificationsLoading} loadError={notificationsError} onRetry={() => setNotificationReload(value => value + 1)}
        onRefresh={() => {
          setNotificationFilter('All');
          setNotificationOffset(0);
          setNotificationReload(value => value + 1);
        }}
        onPrevious={notificationOffset > 0 ? () => setNotificationOffset(value => Math.max(0, value - NOTIFICATION_PAGE_SIZE)) : undefined}
        onNext={notificationOffset + NOTIFICATION_PAGE_SIZE < notificationTotal ? () => setNotificationOffset(value => value + NOTIFICATION_PAGE_SIZE) : undefined}
      />}
      {screen === 'notificationDetails' && <NotificationDetailsScreen t={t} styles={styles} renderFlowHeader={renderFlowHeader} renderBottomNavigation={renderBottomNavigation} setScreen={setScreen} sampleNotifications={notifications} notificationFilter={notificationFilter} setNotificationFilter={setNotificationFilter} selectedNotificationId={selectedNotificationId} setSelectedNotificationId={setSelectedNotificationId} readNotificationIds={readNotificationIds} setReadNotificationIds={setReadNotificationIds} setSelectedOrderId={setSelectedOrderId} onOpenRelatedOrder={(purchaseOrderId: string) => {
        const order = ordersList.find(item => item.purchaseOrderId === purchaseOrderId);
        openRelatedPurchaseOrder(order?.id ?? '', 'notificationDetails');
      }} />}
      <LanguageModalView
        visible={languageModal}
        language={language}
        selectTitle={t.selectLanguage}
        styles={styles}
        onClose={() => setLanguageModal(false)}
        onSelect={setLanguage}
      />
    {__DEV__ && previewMode && screen !== 'login' && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Exit preview and return to login"
          onPress={() => {
            setPreviewMode(false);
            setSelectedOrderId('');
            setSelectedDeliveryId('');
            setSelectedDeliveryIssueId('');
            setSelectedPaymentId('');
            setSelectedNotificationId('');
            setReadNotificationIds([]);
            setNotificationFilter('All');
            setDeliveryOrderFilter(null);
            setPaymentOrderFilter(null);
            setPaymentFilter('All');
            setPaymentInstructionsOpen(false);
            setPaymentInformationBack('dashboard');
            setPaymentHistoryBack('dashboard');
            setPurchaseOrderBack('myPurchaseOrders');
            setDeliveryListBack('myPurchaseOrders');
            setContactBack('login');
            setScreen('login');
          }}
          style={{ position: 'absolute', right: 12, bottom: 112, backgroundColor: '#063B60', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9, zIndex: 90, elevation: 6 }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{t.exitPreview}</Text>
        </TouchableOpacity>
      )}
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
    backgroundColor: C.white,
    // Keep every screen below the Android status bar / camera cutout.
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0,
    // Reserve space for Android gesture navigation on the current emulator.
    paddingBottom: Platform.OS === 'android' ? 24 : 0,
  },
  safeArea: {
    flex: 1,
    backgroundColor: C.white,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: C.white,
  },
  splashTop: {
    height: 42,
    backgroundColor: C.navy,
    borderBottomRightRadius: 45,
  },
  splashStatus: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 8,
  },
  statusText: {
    color: C.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  splashCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 70,
  },
  logoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  logoIcon: {
    width: 62,
    height: 48,
    borderRadius: 16,
    backgroundColor: C.navy,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 5,
    transform: [{ rotate: '-8deg' }],
  },
  logoSymbol: {
    color: C.white,
    fontSize: 38,
    fontWeight: 'bold',
  },
  logoText: {
    fontSize: 36,
    fontWeight: '900',
    color: C.navy,
    letterSpacing: -1.5,
  },
  smallLogoText: {
    fontSize: 27,
  },
  logoTeal: {
    color: C.teal,
  },
  tagline: {
    color: C.navy,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  authHeader: {
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 5,
  },

  formContent: {
    paddingHorizontal: 22,
    paddingTop: 5,
  },
  heading: {
    color: C.navy,
    fontSize: 25,
    fontWeight: '800',
    marginBottom: 4,
  },
  subtitle: {
    color: C.text,
    fontSize: 14,
    marginBottom: 20,
  },
  inputContainer: {
    height: 48,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 11,
    backgroundColor: C.white,
  },
  inputIcon: {
    color: C.navy,
    fontSize: 20,
    width: 30,
    fontWeight: 'bold',
  },
  input: {
    flex: 1,
    color: C.text,
    fontSize: 14,
    paddingVertical: 8,
  },
  eyeIcon: {
    color: C.navy,
    fontSize: 19,
    paddingHorizontal: 5,
  },
  rememberRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 5,
    marginBottom: 17,
  },
  rememberTouch: {
    maxWidth: '100%',
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 17,
    height: 17,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 4,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkedBox: {
    backgroundColor: C.teal,
    borderColor: C.teal,
  },
  checkmark: {
    color: C.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  rememberText: {
    flexShrink: 1,
    color: C.text,
    fontSize: 11,
  },
  forgotLink: {
    color: C.teal,
    fontSize: 11,
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  primaryButton: {
    height: 47,
    borderRadius: 11,
    backgroundColor: C.navy,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 5,
    elevation: 2,
  },
  primaryButtonText: {
    color: C.white,
    fontSize: 15,
    fontWeight: '700',
  },
  orLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 17,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: C.border,
  },
  orText: {
    color: C.navy,
    fontSize: 12,
    marginHorizontal: 10,
  },
  outlineButton: {
    height: 45,
    borderWidth: 1.5,
    borderColor: C.teal,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineButtonText: {
    color: C.teal,
    fontWeight: '700',
    fontSize: 14,
  },
  loginLanguageHeader: {
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 4,
    flexShrink: 0,
  },
  languageCenter: {
    alignItems: 'center',
    marginTop: 17,
    marginBottom: 12,
  },
  languageButton: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 22,
    paddingVertical: 10,
    backgroundColor: C.white,
  },
  languageButtonText: {
    color: C.navy,
    fontSize: 13,
    fontWeight: '700',
  },
  bottomDecoration: {
    height: 65,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  cityRow: {
    height: 35,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.pale,
  },
  cityIcon: {
    color: C.teal,
    fontSize: 23,
  },
  wave: {
    height: 30,
    backgroundColor: C.teal,
    borderTopRightRadius: 100,
    borderTopLeftRadius: 30,
  },
  backButton: {
    paddingHorizontal: 20,
    paddingTop: 8,
    width: 65,
  },
  backArrow: {
    fontSize: 36,
    color: C.navy,
    fontWeight: '400',
  },
  secondaryContent: {
    flexGrow: 1,
    paddingHorizontal: 23,
    alignItems: 'stretch',
    paddingTop: 15,
    paddingBottom: 100,
  },
  headingCenter: {
    color: C.navy,
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 9,
  },
  description: {
    color: C.text,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 25,
    paddingHorizontal: 5,
  },
  loginScrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  backLogin: {
    alignItems: 'center',
    marginTop: 22,
  },
  backLoginText: {
    color: C.teal,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  requirements: {
    paddingVertical: 10,
    paddingHorizontal: 5,
    marginBottom: 12,
  },
  requirementText: {
    color: C.teal,
    fontSize: 12,
    fontWeight: '600',
    marginVertical: 3,
  },
  contactContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 5,
    paddingBottom: 30,
  },
  contactOption: {
    minHeight: 63,
    borderRadius: 12,
    backgroundColor: C.pale,
    borderWidth: 1,
    borderColor: '#D4EEF4',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    marginBottom: 10,
  },
  contactIcon: {
    color: C.navy,
    fontSize: 25,
    width: 43,
    textAlign: 'center',
  },
  contactTextContainer: {
    flex: 1,
  },
  contactTitle: {
    color: C.navy,
    fontWeight: '800',
    fontSize: 14,
  },
  contactDetail: {
    color: C.text,
    fontSize: 12,
    marginTop: 3,
  },
  contactArrow: {
    color: C.teal,
    fontSize: 25,
  },
  orDivider: {
    color: C.navy,
    fontWeight: '700',
    textAlign: 'center',
    marginVertical: 9,
  },
  supportBox: {
    backgroundColor: C.pale,
    borderRadius: 13,
    padding: 13,
  },
  supportTitle: {
    color: C.navy,
    fontWeight: '800',
    fontSize: 15,
    textAlign: 'center',
  },
  supportDescription: {
    color: C.text,
    fontSize: 12,
    textAlign: 'center',
    marginVertical: 7,
  },
  supportInput: {
    minHeight: 75,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 9,
    backgroundColor: C.white,
    padding: 10,
    fontSize: 13,
    color: C.text,
    marginVertical: 7,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25,
  },
  languageModal: {
    width: '100%',
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 20,
    elevation: 8,
  },
  modalTitle: {
    color: C.navy,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 15,
  },
  languageOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: C.pale,
  },
  languageOptionText: {
    color: C.text,
    fontSize: 15,
    fontWeight: '600',
  },
  selectedTick: {
    color: C.green,
    fontWeight: '900',
    fontSize: 18,
  },

  dashboardContainer: {
    flex: 1,
    backgroundColor: C.white,
  },

  dashboardScroll: {
    paddingBottom: 20,
  },

  dashboardHeader: {
    height: 75,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: C.pale,
  },

  dashboardLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  dashboardLogoIcon: {
    width: 38,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },

  dashboardLogoSymbol: {
    color: C.white,
    fontSize: 27,
    fontWeight: 'bold',
  },

  dashboardLogoText: {
    fontSize: 24,
    fontWeight: '900',
    color: C.navy,
    marginLeft: 7,
  },

  notificationButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },

  notificationIcon: {
    fontSize: 27,
    color: C.navy,
  },

  notificationBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: C.red,
    width: 17,
    height: 17,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  notificationBadgeText: {
    color: C.white,
    fontSize: 10,
    fontWeight: 'bold',
  },

  welcomeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 17,
  },

  shopIconCircle: {
    width: 57,
    height: 57,
    borderRadius: 30,
    backgroundColor: C.navy,
    justifyContent: 'center',
    alignItems: 'center',
  },

  shopIcon: {
    fontSize: 30,
    color: C.white,
  },

  welcomeDetails: {
    marginLeft: 12,
    flex: 1,
  },

  welcomeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: C.navy,
  },

  shopIdText: {
    color: C.text,
    fontSize: 13,
    marginTop: 5,
  },

  myOrdersCard: {
    marginHorizontal: 16,
    height: 67,
    borderRadius: 12,
    backgroundColor: C.teal,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    elevation: 3,
  },

  dashboardCardIcon: {
    fontSize: 30,
    color: C.white,
  },

  orderDetails: {
    flex: 1,
    marginLeft: 14,
  },

  orderTitle: {
    color: C.white,
    fontWeight: '800',
    fontSize: 15,
  },

  orderSubtitle: {
    color: C.white,
    fontSize: 13,
    marginTop: 3,
  },

  cardArrow: {
    color: C.white,
    fontSize: 32,
  },

  dashboardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 14,
  },

  dashboardGridCard: {
    width: '48%',
    minHeight: 104,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D3E8F8',
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
    elevation: 1,
  },

  gridIcon: {
    fontSize: 25,
    color: C.navy,
    marginBottom: 3,
  },

  gridTitle: {
    textAlign: 'center',
    color: C.navy,
    fontWeight: '800',
    fontSize: 13,
  },

  gridSubtitle: {
    textAlign: 'center',
    color: C.teal,
    fontSize: 12,
    marginTop: 3,
  },

  quickActionHeading: {
    color: C.navy,
    fontSize: 16,
    fontWeight: '800',
    marginHorizontal: 18,
    marginTop: 3,
    marginBottom: 9,
  },

  viewProductsButton: {
    height: 43,
    backgroundColor: C.navy,
    marginHorizontal: 17,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  viewProductsText: {
    color: C.white,
    fontSize: 14,
    fontWeight: '800',
  },

  dashboardBottomNav: {
    minHeight: 76,
    flexShrink: 0,
    paddingVertical: 6,
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 3,
  },

  navItem: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  navIcon: {
    fontSize: 22,
    color: C.navy,
  },

  navIconActive: {
    fontSize: 23,
    color: C.teal,
    fontWeight: 'bold',
  },

  navText: {
    textAlign: 'center',
    color: C.navy,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },

  navTextActive: {
    textAlign: 'center',
    color: C.teal,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 3,
  },

profileHeader: {
  height: 55,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: 15,
  borderBottomWidth: 1,
  borderBottomColor: C.pale,
  backgroundColor: C.white,
},

profileBackButton: {
  width: 40,
  justifyContent: 'center',
},

profileBackArrow: {
  fontSize: 35,
  color: C.navy,
  lineHeight: 40,
},

profileHeaderTitle: {
  color: C.navy,
  fontSize: 17,
  fontWeight: '800',
},

profileScroll: {
  flexGrow: 1,
  alignItems: 'center',
  paddingHorizontal: 20,
  paddingTop: 16,
  paddingBottom: 25,
},

profileAvatarContainer: {
  width: 110,
  height: 110,
  marginBottom: 8,
},

profileAvatar: {
  width: 100,
  height: 100,
  borderRadius: 55,
  backgroundColor: C.teal,
  alignItems: 'center',
  justifyContent: 'center',
},

profileAvatarIcon: {
  color: C.white,
  fontSize: 43,
  lineHeight: 48,
},

profileAvatarBody: {
  color: C.white,
  fontSize: 30,
  lineHeight: 30,
},

cameraButton: {
  position: 'absolute',
  right: 0,
  bottom: 0,
  width: 34,
  height: 34,
  borderRadius: 18,
  backgroundColor: C.navy,
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 2,
  borderColor: C.white,
},

cameraIcon: {
  fontSize: 16,
},

profileName: {
  color: C.navy,
  fontSize: 19,
  fontWeight: '900',
  marginTop: 2,
},

profileEmail: {
  color: C.text,
  fontSize: 14,
  marginTop: 4,
  marginBottom: 17,
},

profileInfoCard: {
  width: '100%',
  backgroundColor: '#EDF4FF',
  borderRadius: 13,
  paddingHorizontal: 16,
  paddingVertical: 12,
  marginBottom: 14,
},

profileInfoRow: {
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: 39,
},

profileInfoIcon: {
  color: C.navy,
  fontSize: 22,
  width: 42,
  fontWeight: 'bold',
},

profileInfoText: {
  color: C.navy,
  fontSize: 14,
  fontWeight: '600',
},

profileDate: {
  color: C.navy,
  fontSize: 13,
  marginTop: 2,
},

profileActionsCard: {
  width: '100%',
  backgroundColor: C.white,
  borderWidth: 1,
  borderColor: '#D3E8F8',
  borderRadius: 13,
  paddingHorizontal: 13,
  elevation: 1,
},

profileActionRow: {
  height: 49,
  flexDirection: 'row',
  alignItems: 'center',
},

profileActionIcon: {
  width: 42,
  color: C.navy,
  fontSize: 24,
},

profileActionText: {
  flex: 1,
  color: C.navy,
  fontSize: 15,
  fontWeight: '600',
},

profileActionArrow: {
  color: C.navy,
  fontSize: 27,
},

profileActionDivider: {
  height: 1,
  backgroundColor: C.pale,
},

editProfileScroll: {
  paddingHorizontal: 22,
  paddingTop: 20,
  paddingBottom: 30,
},

editProfileField: {
  marginBottom: 18,
},

editProfileLabel: {
  fontSize: 14,
  fontWeight: '600',
  color: '#063B60',
  marginBottom: 8,
},

editProfileInput: {
  height: 50,
  borderWidth: 1,
  borderColor: '#D5E1E8',
  borderRadius: 10,
  paddingHorizontal: 14,
  fontSize: 14,
  color: '#263746',
  backgroundColor: '#FFFFFF',
},

editPasswordContainer: {
  height: 50,
  borderWidth: 1,
  borderColor: '#D5E1E8',
  borderRadius: 10,
  paddingHorizontal: 14,
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: '#FFFFFF',
},

editPasswordInput: {
  flex: 1,
  fontSize: 14,
  color: '#263746',
},

editPasswordToggle: {
  color: '#078C96',
  fontSize: 13,
  fontWeight: '600',
},

saveProfileButton: {
  height: 50,
  backgroundColor: '#078C96',
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 12,
},

saveProfileButtonText: {
  color: '#FFFFFF',
  fontSize: 15,
  fontWeight: '700',
},

cancelProfileButton: {
  height: 48,
  borderWidth: 1,
  borderColor: '#078C96',
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 12,
},

cancelProfileButtonText: {
  color: '#078C96',
  fontSize: 15,
  fontWeight: '600',
},
shopDetailsScroll: {
  paddingHorizontal: 20,
  paddingTop: 15,
  paddingBottom: 25,
},

shopIllustrationContainer: {
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 5,
  marginBottom: 8,
},

shopIllustration: {
  fontSize: 95,
},

shopName: {
  fontSize: 20,
  fontWeight: '700',
  color: '#063B60',
  textAlign: 'center',
  marginTop: 2,
},

shopStatusBadge: {
  alignSelf: 'center',
  backgroundColor: '#D8F8E2',
  paddingHorizontal: 18,
  paddingVertical: 5,
  borderRadius: 20,
  marginTop: 8,
  marginBottom: 15,
},

shopStatusText: {
  color: '#159447',
  fontSize: 13,
  fontWeight: '600',
},

shopInfoContainer: {
  backgroundColor: '#FFFFFF',
  borderRadius: 12,
  paddingHorizontal: 12,
  paddingVertical: 5,
},

shopInfoRow: {
  flexDirection: 'row',
  alignItems: 'center',
  paddingVertical: 13,
},

shopInfoIcon: {
  width: 32,
  fontSize: 19,
  color: '#063B60',
},

shopInfoLabel: {
  width: 75,
  fontSize: 13,
  fontWeight: '600',
  color: '#063B60',
},

shopInfoValue: {
  flex: 1,
  fontSize: 13,
  color: '#172B4D',
},

shopInfoDivider: {
  height: 1,
  backgroundColor: '#E5EDF2',
},

membershipCard: {
  backgroundColor: '#DDF8F7',
  borderRadius: 13,
  padding: 15,
  marginTop: 12,
},

membershipTitle: {
  fontSize: 15,
  fontWeight: '700',
  color: '#063B60',
  textAlign: 'center',
  marginBottom: 12,
},

membershipRow: {
  flexDirection: 'row',
  alignItems: 'center',
  marginVertical: 7,
},

membershipIcon: {
  width: 42,
  fontSize: 23,
  color: '#078C96',
  textAlign: 'center',
},

membershipTextContainer: {
  marginLeft: 8,
},

membershipLabel: {
  fontSize: 12,
  color: '#063B60',
},

membershipValue: {
  fontSize: 13,
  fontWeight: '600',
  color: '#063B60',
  marginTop: 2,
},

backDashboardButton: {
  height: 48,
  backgroundColor: '#075D89',
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 13,
},

backDashboardButtonText: {
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: '700',
},
productTopHeader: {
  height: 55,
  backgroundColor: '#FFFFFF',
  paddingHorizontal: 20,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},

productLogoRow: {
  flexDirection: 'row',
  alignItems: 'center',
},

productLogoIcon: {
  fontSize: 23,
  marginRight: 7,
},

productLogoText: {
  fontSize: 21,
  fontWeight: '800',
  color: '#063B60',
},

productNotification: {
  fontSize: 26,
  color: '#063B60',
},

productNotificationBadge: {
  position: 'absolute',
  right: -5,
  top: -4,
  backgroundColor: '#E53935',
  width: 17,
  height: 17,
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
},

productNotificationBadgeText: {
  color: '#FFFFFF',
  fontSize: 10,
  fontWeight: '700',
},

productScroll: {
  paddingHorizontal: 15,
  paddingTop: 12,
  paddingBottom: 25,
},

productPageTitle: {
  fontSize: 21,
  fontWeight: '700',
  color: '#063B60',
  marginBottom: 12,
},

productSearchBox: {
  height: 43,
  borderWidth: 1,
  borderColor: '#D5E1E8',
  borderRadius: 25,
  flexDirection: 'row',
  alignItems: 'center',
  paddingHorizontal: 14,
  backgroundColor: '#FFFFFF',
},

productSearchIcon: {
  fontSize: 24,
  color: '#647987',
  marginRight: 8,
},

productSearchInput: {
  flex: 1,
  fontSize: 14,
  color: '#263746',
},

categoryScroll: {
  marginTop: 14,
  marginBottom: 14,
  flexGrow: 0,
},

categoryButton: {
  paddingHorizontal: 17,
  height: 35,
  borderRadius: 20,
  borderWidth: 1,
  borderColor: '#CBD8E0',
  alignItems: 'center',
  justifyContent: 'center',
  marginRight: 8,
  backgroundColor: '#FFFFFF',
},

categoryButtonActive: {
  backgroundColor: '#078C96',
  borderColor: '#078C96',
},

categoryButtonText: {
  fontSize: 12,
  color: '#263746',
  fontWeight: '500',
},

categoryButtonTextActive: {
  color: '#FFFFFF',
  fontWeight: '700',
},

productGrid: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
},

productCard: {
  width: '48.5%',
  backgroundColor: '#FFFFFF',
  borderRadius: 12,
  borderWidth: 1,
  borderColor: '#E0E9EE',
  padding: 9,
  marginBottom: 12,
},

productImageContainer: {
  height: 115,
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#F7FAFB',
  borderRadius: 8,
},

productImage: {
  fontSize: 65,
},

productCardName: {
  fontSize: 14,
  fontWeight: '700',
  color: '#063B60',
  marginTop: 8,
},

productCardPrice: {
  fontSize: 16,
  fontWeight: '800',
  color: '#078C96',
  marginTop: 4,
  marginBottom: 9,
},

viewDetailsButton: {
  height: 34,
  borderRadius: 20,
  backgroundColor: '#078C96',
  alignItems: 'center',
  justifyContent: 'center',
},

viewDetailsButtonText: {
  color: '#FFFFFF',
  fontSize: 12,
  fontWeight: '700',
},

noProductsText: {
  textAlign: 'center',
  color: '#71818C',
  marginTop: 30,
  fontSize: 14,
},
productDetailsHeader: {
  height: 50,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: 18,
  backgroundColor: '#FFFFFF',
},

detailsBackButton: {
  width: 35,
  height: 35,
  justifyContent: 'center',
},

detailsBackArrow: {
  fontSize: 32,
  color: '#063B60',
},

detailsHeaderTitle: {
  fontSize: 18,
  fontWeight: '700',
  color: '#063B60',
},

productDetailsScroll: {
  paddingHorizontal: 18,
  paddingTop: 10,
  paddingBottom: 25,
},

detailsImageContainer: {
  height: 185,
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#FFFFFF',
},

detailsProductImage: {
  fontSize: 115,
},

detailsProductName: {
  fontSize: 20,
  fontWeight: '700',
  color: '#063B60',
  marginTop: 5,
},

detailsPriceRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginTop: 5,
},

detailsProductPrice: {
  fontSize: 25,
  fontWeight: '800',
  color: '#078C96',
},

stockBadge: {
  backgroundColor: '#12B76A',
  paddingHorizontal: 13,
  paddingVertical: 6,
  borderRadius: 20,
},

stockBadgeText: {
  color: '#FFFFFF',
  fontSize: 12,
  fontWeight: '700',
},

detailsDescription: {
  fontSize: 14,
  color: '#263746',
  marginTop: 7,
  marginBottom: 12,
},

detailsInfoCard: {
  backgroundColor: '#E7F1F7',
  borderRadius: 12,
  paddingHorizontal: 12,
  paddingVertical: 10,
},

detailsInfoRow: {
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: 28,
},

detailsInfoIcon: {
  width: 30,
  fontSize: 17,
  color: '#063B60',
},

detailsInfoLabel: {
  width: 105,
  fontSize: 12,
  color: '#263746',
},

detailsInfoColon: {
  width: 15,
  fontSize: 12,
  color: '#263746',
},

detailsInfoValue: {
  flex: 1,
  fontSize: 12,
  fontWeight: '600',
  color: '#063B60',
},

quantitySelector: {
  height: 42,
  borderWidth: 1,
  borderColor: '#CBD8E0',
  borderRadius: 25,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: 12,
  marginTop: 12,
  alignSelf: 'center',
  width: '65%',
},

quantityButton: {
  width: 32,
  height: 32,
  alignItems: 'center',
  justifyContent: 'center',
},

quantityButtonText: {
  fontSize: 25,
  fontWeight: '600',
  color: '#063B60',
},

quantityValue: {
  fontSize: 16,
  fontWeight: '700',
  color: '#063B60',
},

addToRequestButton: {
  height: 43,
  backgroundColor: '#075D89',
  borderRadius: 9,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 12,
},

addToRequestIcon: {
  fontSize: 17,
  marginRight: 8,
},

addToRequestText: {
  fontSize: 14,
  fontWeight: '700',
  color: '#FFFFFF',
},
cycleHeader: {
  height: 52,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: 18,
  backgroundColor: '#FFFFFF',
},

cycleBackButton: {
  width: 35,
  height: 35,
  justifyContent: 'center',
},

cycleBackArrow: {
  fontSize: 32,
  color: '#063B60',
},

cycleHeaderTitle: {
  fontSize: 18,
  fontWeight: '700',
  color: '#063B60',
},

cycleScroll: {
  paddingHorizontal: 15,
  paddingTop: 15,
  paddingBottom: 25,
},

cycleCard: {
  minHeight: 83,
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#E0E9EE',
  borderRadius: 13,
  paddingHorizontal: 12,
  paddingVertical: 12,
  flexDirection: 'row',
  alignItems: 'center',
  marginBottom: 10,
  elevation: 2,
},

activeCycleCard: {
  backgroundColor: '#DDF8F7',
  borderColor: '#C5EFEC',
},

cycleCalendar: {
  width: 43,
  height: 43,
  alignItems: 'center',
  justifyContent: 'center',
  marginRight: 10,
},

cycleCalendarIcon: {
  fontSize: 31,
  color: '#075D89',
},

cycleCardContent: {
  flex: 1,
},

cycleTitleRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},

cycleName: {
  fontSize: 14,
  fontWeight: '700',
  color: '#063B60',
  flexShrink: 1,
},

cycleActiveBadge: {
  backgroundColor: '#12B76A',
  paddingHorizontal: 10,
  paddingVertical: 4,
  borderRadius: 15,
  marginLeft: 5,
},

cycleActiveBadgeText: {
  fontSize: 11,
  color: '#FFFFFF',
  fontWeight: '700',
},

cycleDate: {
  fontSize: 12,
  color: '#263746',
  marginTop: 6,
},

cycleArrow: {
  fontSize: 27,
  color: '#063B60',
  marginLeft: 8,
},


catalogueTitleRow: {
  flexDirection: 'row',
  alignItems: 'center',
  marginBottom: 12,
},

catalogueBackButton: {
  width: 30,
  justifyContent: 'center',
},

catalogueBackArrow: {
  fontSize: 32,
  color: '#063B60',
},

bottomNavigation: {
  height: 65,
  backgroundColor: '#FFFFFF',
  borderTopWidth: 1,
  borderTopColor: '#E0E9EE',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-around',
  paddingHorizontal: 5,
},

bottomNavItem: {
  flex: 1,
  alignItems: 'center',
  justifyContent: 'center',
},

bottomNavIcon: {
  fontSize: 21,
  color: '#71818C',
},

bottomNavText: {
  fontSize: 10,
  color: '#71818C',
  marginTop: 3,
},

activeNavText: {
  color: '#078C96',
  fontWeight: '700',
},

  cycleDetailsScroll: {
    padding: 18,
    paddingBottom: 24,
  },
  cycleDetailsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE8EE',
    padding: 18,
  },
  cycleDetailsTitle: {
    color: C.navy,
    fontSize: 20,
    fontWeight: '700',
  },
  cycleDetailsDivider: {
    height: 1,
    backgroundColor: '#E3EBEF',
    marginVertical: 14,
  },
  cycleDetailsLabel: {
    color: C.grey,
    fontSize: 12,
    marginTop: 12,
  },
  cycleDetailsValue: {
    color: C.navy,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 3,
  },
  cycleProductsScroll: {
    flexGrow: 1,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingBottom: 20,
  },

  cycleProductBanner: {
    minHeight: 65,
    backgroundColor: '#DDF7F8',
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },

  cycleProductCalendar: {
    fontSize: 28,
    color: '#063B60',
    marginRight: 12,
  },

  cycleProductBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#063B60',
  },

  cycleProductBannerDate: {
    fontSize: 12,
    color: '#263746',
    marginTop: 3,
  },

  availableProductsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#063B60',
    marginBottom: 10,
  },

  cycleProductCard: {
    minHeight: 91,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1EAF0',
    borderRadius: 12,
    padding: 9,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
  },

  cycleProductImage: {
    width: 78,
    height: 70,
    backgroundColor: '#F3F8FA',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cycleProductInfo: {
    flex: 1,
    marginLeft: 11,
  },

  cycleProductName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#063B60',
  },

  cycleProductPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#263746',
    marginTop: 4,
  },

  cycleProductMOQ: {
    fontSize: 12,
    color: '#526A7B',
    marginTop: 3,
  },

  productCheckbox: {
    width: 23,
    height: 23,
    borderWidth: 1.5,
    borderColor: '#B8C9D3',
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  productCheckboxSelected: {
    backgroundColor: '#078C96',
    borderColor: '#078C96',
  },

  productCheckboxTick: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },

  nextQuantityButton: {
    height: 46,
    backgroundColor: '#075D89',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 10,
  },

  nextQuantityButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  quantityScreenScroll: {
    flexGrow: 1,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingBottom: 20,
  },

  quantityProductCard: {
    minHeight: 105,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1EAF0',
    borderRadius: 12,
    padding: 9,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
  },

  quantityProductImage: {
    width: 65,
    height: 70,
    backgroundColor: '#F3F8FA',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quantityProductInfo: {
    flex: 1,
    marginLeft: 9,
  },

  quantityItemTotal: {
    fontSize: 11,
    fontWeight: '700',
    color: '#063B60',
    marginTop: 7,
  },

  quantityControls: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  quantityControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  quantityControlButton: {
    width: 28,
    height: 28,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#CBD8E0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  quantityControlText: {
    fontSize: 19,
    color: '#063B60',
    fontWeight: '600',
  },

  quantityControlValue: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#063B60',
  },

  quantitySummaryCard: {
    backgroundColor: '#DDF2FA',
    borderRadius: 11,
    padding: 13,
    marginTop: 5,
  },

  quantitySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 5,
  },

  quantitySummaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#063B60',
  },

  quantitySummaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#063B60',
  },

  quantitySummaryAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: '#063B60',
  },

  reviewRequestButton: {
    height: 45,
    backgroundColor: '#075D89',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 10,
  },

  reviewRequestButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  reviewScroll: {
    flexGrow: 1,
    padding: 15,
    paddingBottom: 25,
  },

  reviewCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1EAF0',
    borderRadius: 12,
    paddingHorizontal: 10,
    marginBottom: 12,
  },

  reviewProductRow: {
    minHeight: 65,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F5',
    paddingVertical: 8,
  },

  reviewProductName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#063B60',
    marginLeft: 8,
  },

  reviewQuantity: {
    fontSize: 11,
    color: '#063B60',
    marginHorizontal: 8,
  },

  reviewPrice: {
    fontSize: 11,
    fontWeight: '700',
    color: '#063B60',
  },

  reviewNotesLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#063B60',
    marginTop: 15,
    marginBottom: 7,
  },

  reviewNotesInput: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#C7D8E3',
    borderRadius: 9,
    padding: 12,
    color: '#063B60',
    backgroundColor: '#FFFFFF',
    textAlignVertical: 'top',
  },

  confirmationContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 40,
  },

  confirmationCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#17B66D',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },

  confirmationTick: {
    color: '#FFFFFF',
    fontSize: 67,
    fontWeight: '700',
  },

  confirmationTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#063B60',
    textAlign: 'center',
  },

  confirmationMessage: {
    fontSize: 15,
    color: '#24445E',
    textAlign: 'center',
    lineHeight: 23,
    marginTop: 10,
    marginBottom: 28,
  },

  confirmationInfoCard: {
    backgroundColor: '#DDF2FA',
    borderRadius: 12,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },

  confirmationReference: {
    color: '#063B60',
    fontSize: 13,
    marginTop: 6,
  },

  confirmationBackButton: {
    height: 46,
    borderWidth: 1,
    borderColor: '#078C96',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },

  confirmationBackText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#078C96',
  },

  questionTypeButton: {
    flex: 1, borderRadius: 9, borderWidth: 1, borderColor: '#B8D9E8',
    padding: 12, alignItems: 'center', marginRight: 8,
  },
  questionTypeSelected: { backgroundColor: '#078C96', borderColor: '#078C96' },
  questionTypeText: { color: '#063B60', fontWeight: '600' },
  questionTypeTextSelected: { color: '#FFFFFF', fontWeight: '700' },
  questionInput: {
    minHeight: 130, borderWidth: 1, borderColor: '#B8D9E8', borderRadius: 10,
    padding: 12, backgroundColor: '#FFFFFF', color: '#063B60', marginBottom: 8,
  },
  deliveryHero: { backgroundColor: '#DDF7F8', borderRadius: 16, padding: 22, alignItems: 'center', marginBottom: 16 },
  deliveryHeroIcon: { color: '#079C8B', fontSize: 56, fontWeight: '800' },
  deliveryHeroTitle: { color: '#063B60', fontSize: 23, fontWeight: '800', marginTop: 8, textAlign: 'center' },
  deliveryHeroSubtitle: { color: '#60758A', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 10 },
  deliveryOutlineButton: { borderColor: '#078C96', borderWidth: 1.5, borderRadius: 10, padding: 13, alignItems: 'center', marginTop: 10 },
  deliveryOutlineText: { color: '#075D89', fontSize: 14, fontWeight: '700' },
  deliveryTypeButton: { flex: 1, borderColor: '#B8D9E8', borderWidth: 1, borderRadius: 12, paddingVertical: 13, alignItems: 'center', backgroundColor: '#FFFFFF' },
  deliveryTypeActive: { backgroundColor: '#075D89', borderColor: '#075D89' },
  deliveryTypeText: { color: '#063B60', fontSize: 12, fontWeight: '700' },
  deliveryCheck: { color: '#078C96', fontSize: 28 },
  deliveryDescription: { borderWidth: 1, borderColor: '#B8D9E8', borderRadius: 12, backgroundColor: '#FFFFFF', color: '#063B60', minHeight: 120, padding: 12 },
  orderItemRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#E5EDF3',
  },
  requestScreenBody: { padding: 16, paddingBottom: 30 },
  requestSectionTitle: { fontSize: 17, fontWeight: '700', color: '#063B60', marginBottom: 14 },
  requestCard: { padding: 16, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE8EE', marginBottom: 12 },
  requestRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  requestTitle: { color: '#063B60', fontSize: 14, fontWeight: '700', flexShrink: 1 },
  requestMuted: { color: '#60758A', fontSize: 13, lineHeight: 20, marginTop: 4 },
  requestStatus: { color: '#0B8062', backgroundColor: '#E3F8EF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, fontSize: 11, fontWeight: '700' },
  requestStatusPending: { color: '#936400', backgroundColor: '#FFF3D2', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, fontSize: 11, fontWeight: '700' },
  requestAmount: { color: '#063B60', fontSize: 14, fontWeight: '700', marginTop: 6 },
  requestLink: { color: '#078C96', fontSize: 13, fontWeight: '700', marginTop: 10 },
  requestInfoBox: { backgroundColor: '#DDF7F8', padding: 16, borderRadius: 12, marginBottom: 18 },
  historyFilter: { backgroundColor: '#EAF8FC', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 16, marginRight: 8 },
  historyFilterActive: { backgroundColor: '#078C96' },
  historyFilterText: { color: '#063B60', fontSize: 12, fontWeight: '600' },
  historyFilterTextActive: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  historyDetailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#E5EDF3', gap: 12 },
  requestPrimary: { backgroundColor: '#075D89', borderRadius: 10, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, marginTop: 10, marginBottom: 12 },
  requestPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

});
