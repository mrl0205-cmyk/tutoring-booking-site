import { useState, useEffect } from 'react';

// --- !!! IMPORTANT !!! ---
// This should be your Google Apps Script Web App URL
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyQG9I4A7Az-WGQJDmg8PSb36Y9RRCqJisoThj-x05kt0prZWCxeiDGrYh91ObOrmWn/exec";

// --- Configuration for Tutoring Sessions ---
const TUTORING_DAYS: number[] = [1, 3]; // 1: Monday, 3: Wednesday
const TUTORING_TIMES: string[] = ["16:15", "17:15"]; // 4:15 PM, 5:15 PM
const MAX_CHILDREN_PER_SLOT: number = 4;

// --- Type Definitions for TypeScript ---
interface Booking {
    childName: string;
    parentName: string;
    email: string;
    phone: string;
}

interface BookingsData {
    [slotId: string]: Booking[];
}

interface SelectedSlot {
    day: number;
    time: string;
    slotId: string;
    slotDate: Date;
}

interface ConfirmationData {
    date: Date;
    time: string;
    childName: string;
}


// --- Helper Components ---
const CalendarIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 mr-2">
        <rect width="18" height="18" x="3" y="4" rx="2" ry="2"></rect><line x1="16" x2="16" y1="2" y2="6"></line><line x1="8" x2="8" y1="2" y2="6"></line><line x1="3" x2="21" y1="10" y2="10"></line>
    </svg>
);

// Helper function to format time from 24-hour to 12-hour without AM/PM
const formatTimeSimple = (time24: string): string => {
    const [hours, minutes] = time24.split(':');
    let hoursInt = parseInt(hours, 10);
    if (hoursInt > 12) {
        hoursInt -= 12;
    }
    return `${hoursInt}:${minutes}`;
};

// --- Main App Component ---
export default function App() {
    const [currentDate, setCurrentDate] = useState(new Date());
    const [bookings, setBookings] = useState<BookingsData>({});
    const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    
    // Form state
    const [childName, setChildName] = useState("");
    const [parentName, setParentName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    
    const [isLoading, setIsLoading] = useState(true);
    const [bookingMessage, setBookingMessage] = useState({ type: '', text: '' });
    const [modalError, setModalError] = useState('');
    const [confirmationData, setConfirmationData] = useState<ConfirmationData | null>(null);

    useEffect(() => {
        if (!SCRIPT_URL.startsWith("https://")) {
            setIsLoading(false);
            console.warn("Google Apps Script URL is not set. Please follow the instructions.");
            return;
        }

        setIsLoading(true);
        
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth() + 1; // Month is 1-indexed for the script
        
        fetch(`${SCRIPT_URL}?year=${year}&month=${month}`)
            .then(res => res.json())
            .then(data => {
                setBookings(data.bookings);
                setIsLoading(false);
            })
            .catch(error => {
                console.error("Error fetching booking data:", error);
                setBookingMessage({ type: 'error', text: 'Could not load booking data.' });
                setIsLoading(false);
            });

    }, [currentDate]);

    const handleSlotClick = (day: number, time: string) => {
        const slotDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
        const slotId = `${slotDate.getFullYear()}-${String(slotDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}_${time}`;
        const currentBookings = bookings[slotId] || [];
        if (currentBookings.length < MAX_CHILDREN_PER_SLOT) {
            setSelectedSlot({ day, time, slotId, slotDate });
            setModalError('');
            setIsModalOpen(true);
        } else {
             setBookingMessage({ type: 'error', text: 'This session is full.' });
             setTimeout(() => setBookingMessage({ type: '', text: '' }), 3000);
        }
    };
    
    const handleBookingConfirm = async () => {
        if (!selectedSlot) {
            setModalError("No slot selected. Please close and try again.");
            return;
        }
        if (!childName.trim() || !parentName.trim() || !email.trim() || !phone.trim()) {
            setModalError("Please fill out all fields.");
            return;
        }
        
        setModalError('Booking in progress...');

        const bookingData = {
            slotId: selectedSlot.slotId,
            childName: childName.trim(),
            parentName: parentName.trim(),
            email: email.trim(),
            phone: phone.trim(),
        };

        try {
            const response = await fetch(SCRIPT_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8',
                },
                body: JSON.stringify(bookingData),
            });
            const result = await response.json();

            if (result.status === "success") {
                setConfirmationData({
                    date: selectedSlot.slotDate,
                    time: selectedSlot.time,
                    childName: childName.trim(),
                });
                
                // Optimistically update UI
                const updatedBookings = { ...bookings };
                if (!updatedBookings[selectedSlot.slotId]) {
                    updatedBookings[selectedSlot.slotId] = [];
                }
                updatedBookings[selectedSlot.slotId].push({ 
                    childName: childName.trim(),
                    parentName: parentName.trim(),
                    email: email.trim(),
                    phone: phone.trim()
                });
                setBookings(updatedBookings);

                setIsModalOpen(false);
                setChildName("");
                setParentName("");
                setEmail("");
                setPhone("");
                
            } else {
                 setModalError(result.message || 'An unknown error occurred.');
            }
        } catch (error) {
            console.error("Error submitting booking:", error);
            setModalError('Could not complete booking. Please try again.');
        }
    };

    const calendarDays = [];
    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
    const daysInMonth = endOfMonth.getDate();
    const startDayOfWeek = startOfMonth.getDay();

    for (let i = 0; i < startDayOfWeek; i++) {
        calendarDays.push(<div key={`empty-${i}`} className="border rounded-lg bg-gray-50"></div>);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
        const dayOfWeek = date.getDay();
        const isTutoringDay = TUTORING_DAYS.includes(dayOfWeek);
        const isPast = date < new Date() && date.toDateString() !== new Date().toDateString();

        calendarDays.push(
            <div key={day} className={`border rounded-lg p-2 flex flex-col min-h-[120px] ${isPast ? 'bg-gray-100 text-gray-400' : 'bg-white'}`}>
                <div className="font-bold">{day}</div>
                {isTutoringDay && !isPast && (
                    <div className="mt-1 space-y-1 overflow-y-auto">
                        {TUTORING_TIMES.map(time => {
                            const slotId = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}_${time}`;
                            const spotsTaken = bookings[slotId] ? bookings[slotId].length : 0;
                            const spotsLeft = MAX_CHILDREN_PER_SLOT - spotsTaken;
                            const isFull = spotsLeft <= 0;

                            return (
                                <button key={time} onClick={() => handleSlotClick(day, time)} disabled={isFull} className={`w-full text-left text-xs p-1.5 rounded-md transition-colors ${isFull ? 'bg-red-100 text-red-600 cursor-not-allowed' : 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'}`}>
                                    <div className="font-semibold">{formatTimeSimple(time)}</div>
                                    <span>{spotsLeft} spot{spotsLeft !== 1 ? 's' : ''} left</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }
    
    if (confirmationData) {
        return (
             <div className="bg-gray-50 min-h-screen flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-lg text-center transform transition-all">
                     <svg className="w-16 h-16 mx-auto text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    <h2 className="text-3xl font-bold text-gray-800 mt-4">Booking Confirmed!</h2>
                    <p className="text-gray-600 mt-2">
                        Thank you! <span className="font-semibold text-indigo-600">{confirmationData.childName}</span> is booked for a tutoring session on:
                    </p>
                    <div className="mt-4 bg-indigo-50 rounded-lg p-4 text-lg font-semibold text-indigo-800">
                       {confirmationData.date.toLocaleDateString('default', { weekday: 'long', month: 'long', day: 'numeric' })}
                       <br/>
                       at {formatTimeSimple(confirmationData.time)}
                    </div>
                     <button onClick={() => setConfirmationData(null)} className="mt-6 w-full px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 transition-colors shadow-md">
                        Book Another Session
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-gray-50 min-h-screen font-sans p-4 sm:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto">
                <header className="flex items-center justify-between mb-6 pb-4 border-b border-gray-200">
                    <div className="flex items-center">
                       <CalendarIcon />
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">Tutoring Booking</h1>
                    </div>
                     {bookingMessage.text && <div className={`p-2 text-sm rounded-md ${bookingMessage.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{bookingMessage.text}</div>}
                </header>

                <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-lg">
                    <div className="flex justify-between items-center mb-4">
                        <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))} className="px-4 py-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 shadow-sm">&lt; Prev</button>
                        <h2 className="text-xl sm:text-2xl font-semibold text-gray-700">{currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}</h2>
                        <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))} className="px-4 py-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 shadow-sm">Next &gt;</button>
                    </div>
                    {isLoading ? <div className="text-center p-10">Loading bookings...</div> : 
                        SCRIPT_URL.includes("YOUR_GOOGLE_APPS_SCRIPT_URL_HERE") ? <div className="text-center p-10 text-red-600 bg-red-50 rounded-lg">Please set your Google Apps Script URL in the code to enable booking.</div> :
                        (<>
                            <div className="grid grid-cols-7 gap-2 text-center font-medium text-gray-500 text-xs sm:text-sm mb-2"><div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div></div>
                            <div className="grid grid-cols-7 gap-2">{calendarDays}</div>
                        </>)
                    }
                </div>
            </div>
            {isModalOpen && selectedSlot && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-md">
                        <h3 className="text-2xl font-bold text-gray-800 mb-2">Confirm Your Booking</h3>
                        <p className="text-gray-600 mb-6">For: <span className="font-semibold text-indigo-600">{selectedSlot.slotDate.toLocaleDateString('default', { month: 'long', day: 'numeric' })} at {formatTimeSimple(selectedSlot.time)}</span></p>
                        <div className="space-y-4">
                             <div>
                                <label htmlFor="childName" className="block text-sm font-medium text-gray-700">Child's Name</label>
                                <input type="text" id="childName" value={childName} onChange={(e) => setChildName(e.target.value)} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                            </div>
                             <div>
                                <label htmlFor="parentName" className="block text-sm font-medium text-gray-700">Parent's Name</label>
                                <input type="text" id="parentName" value={parentName} onChange={(e) => setParentName(e.target.value)} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg" />
                            </div>
                             <div>
                                <label htmlFor="email" className="block text-sm font-medium text-gray-700">Email</label>
                                <input type="email" id="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg" />
                            </div>
                             <div>
                                <label htmlFor="phone" className="block text-sm font-medium text-gray-700">Phone</label>
                                <input type="tel" id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg" />
                            </div>
                        </div>
                        {modalError && <div className="text-red-600 bg-red-100 p-3 rounded-lg text-sm my-4">{modalError}</div>}
                        <div className="flex justify-end space-x-3 mt-6">
                            <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300">Cancel</button>
                            <button onClick={handleBookingConfirm} className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-md">Confirm</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}