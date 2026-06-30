import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { db } from '../firebase';
import { collection, addDoc, getDocs, doc, updateDoc, increment } from 'firebase/firestore';
import { Camera, MapPin, UploadCloud, CheckCircle, AlertCircle, X, UserCheck, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

// Fix for default marker icon in react-leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

function getDistanceFromLatLonInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  var R = 6371; // Radius of the earth in km
  var dLat = deg2rad(lat2-lat1);  
  var dLon = deg2rad(lon2-lon1); 
  var a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * 
    Math.sin(dLon/2) * Math.sin(dLon/2)
    ; 
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); 
  var d = R * c; // Distance in km
  return d;
}

function deg2rad(deg: number) {
  return deg * (Math.PI/180)
}

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    const data = await res.json();
    if (data && data.display_name) {
      return data.display_name;
    }
  } catch (e) {
    console.error("Reverse geocoding failed", e);
  }
  return `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`;
}

async function geocode(address: string): Promise<{lat: number, lng: number} | null> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}`);
    const data = await res.json();
    if (data && data.length > 0) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    }
  } catch (e) {
    console.error("Geocoding failed", e);
  }
  return null;
}

function LocationMarker({ location, setLocation, setFormData }: { location: any, setLocation: any, setFormData: any }) {
  const map = useMapEvents({
    async click(e) {
      const newLoc = { lat: e.latlng.lat, lng: e.latlng.lng };
      setLocation(newLoc);
      const address = await reverseGeocode(newLoc.lat, newLoc.lng);
      setFormData((prev: any) => ({ ...prev, locationAddress: address }));
    },
  });

  return location === null ? null : (
    <Marker position={[location.lat, location.lng]}>
      <Popup>Selected Location</Popup>
    </Marker>
  );
}

export default function ReportIssue() {
  const { currentUser, userData } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    locationAddress: '',
  });

  const [location, setLocation] = useState<{lat: number, lng: number} | null>(null);
  const [mapCenter, setMapCenter] = useState({ lat: 20.5937, lng: 78.9629 });
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // AI Results
  const [authPerson, setAuthPerson] = useState<{name: string, contact: string} | null>(null);

  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [imageAnalysis, setImageAnalysis] = useState<{severity: string, priority: number, department: string, authorizedPerson?: string, authorizedPersonContact?: string} | null>(null);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          setMapCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          if (!location) {
             setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
             const address = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
             setFormData(prev => ({ ...prev, locationAddress: address }));
          }
        },
        async (error) => {
          console.warn("Initial geolocation warning:", error.message);
          try {
            const res = await fetch('https://ipapi.co/json/');
            const data = await res.json();
            if (data && data.latitude && data.longitude) {
              setMapCenter({ lat: data.latitude, lng: data.longitude });
              if (!location) {
                 setLocation({ lat: data.latitude, lng: data.longitude });
                 const address = await reverseGeocode(data.latitude, data.longitude);
                 setFormData(prev => ({ ...prev, locationAddress: address }));
              }
            }
          } catch(e) {
            console.error("Initial IP fallback failed", e);
          }
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
      );
    }
  }, []);

  const handleMapClick = (e: any) => {
    if (e.detail?.latLng) {
       const newLoc = { lat: e.detail.latLng.lat, lng: e.detail.latLng.lng };
       setLocation(newLoc);
       setFormData(prev => ({ ...prev, locationAddress: `Lat: ${newLoc.lat.toFixed(4)}, Lng: ${newLoc.lng.toFixed(4)}` }));
    }
  };

  const handleMarkerDragEnd = (e: any) => {
    if (e.latLng) {
       const newLoc = { lat: e.latLng.lat(), lng: e.latLng.lng() };
       setLocation(newLoc);
       setFormData(prev => ({ ...prev, locationAddress: `Lat: ${newLoc.lat.toFixed(4)}, Lng: ${newLoc.lng.toFixed(4)}` }));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("File must be smaller than 5MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (file.type.startsWith('video/')) {
        setImageBase64(event.target?.result as string);
        return;
      }
      // Basic image compression using canvas
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        
        // Convert to base64 jpeg
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        setImageBase64(dataUrl);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const getLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const newLoc = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          setLocation(newLoc);
          setMapCenter(newLoc);
          
          const address = await reverseGeocode(newLoc.lat, newLoc.lng);
          setFormData(prev => ({ ...prev, locationAddress: address }));
        },
        async (error) => {
          console.warn("Geolocation warning:", error.message);
          try {
            const res = await fetch('https://ipapi.co/json/');
            const data = await res.json();
            if (data && data.latitude && data.longitude) {
              const newLoc = { lat: data.latitude, lng: data.longitude };
              setLocation(newLoc);
              setMapCenter(newLoc);
              const address = await reverseGeocode(data.latitude, data.longitude);
              setFormData(prev => ({ ...prev, locationAddress: address }));
              return;
            }
          } catch(e) {
            console.error("IP fallback failed", e);
          }
          let errorMessage = "Could not get your location automatically. Please enter it manually.";
          if (error.code === error.PERMISSION_DENIED) {
            errorMessage = "Location access denied. Please enable location permissions or enter address manually.";
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            errorMessage = "Location information is unavailable right now. Please enter it manually.";
          } else if (error.code === error.TIMEOUT) {
            errorMessage = "Location request timed out. Please enter it manually.";
          }
          setError(errorMessage);
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
      );
    } else {
      setError("Geolocation is not supported by your browser");
    }
  };

  const handleGeocodeLocation = async () => {
    if (!formData.locationAddress) return;
    const coords = await geocode(formData.locationAddress);
    if (coords) {
      setLocation(coords);
      setMapCenter(coords);
    } else {
      setError("Could not find coordinates for this address.");
    }
  };

  const handleAnalyzeImage = async () => {
    if (!imageBase64) return;
    setAnalyzingImage(true);
    setImageAnalysis(null);
    try {
      const severityResponse = await fetch('/api/analyze-severity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title || "Image analysis",
          description: formData.description || "Checking severity from image",
          locationAddress: formData.locationAddress || "Unknown",
          imageBase64: imageBase64
        })
      });

      if (!severityResponse.ok) throw new Error("Failed to analyze severity");
      const analysis = await severityResponse.json();
      setImageAnalysis(analysis);
    } catch (err) {
      console.error(err);
      setError("Failed to analyze image");
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userData) return;
    setLoading(true);
    setError('');

    try {
      if (location) {
        const issuesSnapshot = await getDocs(collection(db, 'issues'));
        let isDuplicate = false;
        issuesSnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.coordinates && data.status !== 'RESOLVED') {
            const dist = getDistanceFromLatLonInKm(location.lat, location.lng, data.coordinates.lat, data.coordinates.lng);
            if (dist < 0.05) { // 50 meters
              isDuplicate = true;
            }
          }
        });

        if (isDuplicate) {
          setError('An active issue has already been reported very close to this location. Please check the dashboard or upvote the existing issue.');
          setLoading(false);
          return;
        }
      }

      // 1. Analyze severity using our backend Gemini API
      let analysis = imageAnalysis;
      if (!analysis) {
        const severityResponse = await fetch('/api/analyze-severity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formData.title,
            description: formData.description,
            locationAddress: formData.locationAddress,
            imageBase64: imageBase64
          })
        });

        if (!severityResponse.ok) throw new Error("Failed to analyze severity");
        analysis = await severityResponse.json();
      }

      setAuthPerson({
        name: analysis.authorizedPerson || 'Local Authority',
        contact: analysis.authorizedPersonContact || 'N/A'
      });

      // 2. Save to Firestore
      const ticketId = 'TKT-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      const issueData = {
        ticketId,
        title: formData.title,
        description: formData.description,
        locationAddress: formData.locationAddress,
        coordinates: location,
        reporterId: currentUser.uid,
        reporterName: userData.name,
        reporterAadhar: userData.aadharNumber || '',
        createdAt: Date.now(),
        status: 'REVIEWED',
        severity: analysis.severity || 'MEDIUM',
        priority: analysis.priority || 5,
        department: analysis.department || 'Public Works',
        authorizedPerson: analysis.authorizedPerson || null,
        authorizedPersonContact: analysis.authorizedPersonContact || null,
        imageUrl: imageBase64 
      };

      const docRef = await addDoc(collection(db, 'issues'), issueData);

      // Award 10 points
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, {
        points: increment(10)
      });

      // 3. Mock send receipt email
      await fetch('/api/send-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentUser.email, complaintId: docRef.id })
      });

      setTicketId(ticketId);

    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to submit report');
      setLoading(false);
    }
  };

  if (ticketId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] pb-12">
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white p-8 rounded-2xl shadow-sm border border-green-100 text-center max-w-md w-full"
        >
          <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-2xl bg-green-100 mb-6">
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Report Submitted</h2>
          <div className="bg-slate-100 px-4 py-2 rounded-lg inline-block mb-4">
             <span className="text-sm text-slate-500 mr-2">Ticket ID:</span>
             <span className="font-mono font-bold text-slate-900">{ticketId}</span>
          </div>
          <p className="text-slate-600 mb-6">
            Thank you for reporting this issue. Our AI has categorized it and notified the appropriate authorities. A receipt has been sent to your email.
          </p>
          
          {authPerson && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 text-left">
              <div className="flex items-center text-slate-700 font-semibold mb-2">
                <UserCheck className="w-4 h-4 mr-2" />
                Assigned Authority
              </div>
              <p className="text-sm text-slate-900 font-medium">{authPerson.name}</p>
              <p className="text-xs text-slate-500 mt-1">Contact: {authPerson.contact}</p>
            </div>
          )}

          <button
            onClick={() => navigate('/citizen')}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl transition-colors"
          >
            Back to Dashboard
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 transition-colors">
      <div className="mb-8 border-b border-slate-100 dark:border-slate-700 pb-6 transition-colors">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Report an Issue</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Help us resolve infrastructure problems in your area.</p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 flex items-start rounded-lg border border-red-100 dark:border-red-900/30 transition-colors">
          <AlertCircle className="h-5 w-5 mr-3 mt-0.5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">Issue Title</label>
          <input
            type="text"
            name="title"
            required
            placeholder="e.g. Large pothole on Main Street"
            className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all dark:text-white"
            value={formData.title}
            onChange={handleInputChange}
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">Description</label>
          <textarea
            name="description"
            required
            rows={4}
            placeholder="Please provide details about the problem and how it affects the community..."
            className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all resize-none dark:text-white"
            value={formData.description}
            onChange={handleInputChange}
          ></textarea>
        </div>

        <div>
          <div className="flex justify-between items-end mb-2">
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Location Address</label>
            <button
              type="button"
              onClick={getLocation}
              className="text-sm text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center font-medium transition-colors"
            >
              <MapPin className="h-4 w-4 mr-1" />
              Use Current Location
            </button>
          </div>
          <div className="flex gap-2 mb-4">
            <input
              type="text"
              name="locationAddress"
              required
              placeholder="Enter street address or landmark"
              className="flex-1 px-4 py-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all dark:text-white"
              value={formData.locationAddress}
              onChange={handleInputChange}
            />
            <button
              type="button"
              onClick={handleGeocodeLocation}
              className="px-4 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center"
              title="Find on map"
            >
              <Search className="h-5 w-5" />
            </button>
          </div>
          
          <div className="h-64 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-600 relative transition-colors z-0">
            <MapContainer
              center={[mapCenter.lat, mapCenter.lng]}
              zoom={14}
              style={{ width: '100%', height: '100%' }}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              <LocationMarker location={location} setLocation={setLocation} setFormData={setFormData} />
            </MapContainer>
            <div className="absolute top-2 left-2 bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm border border-white dark:border-slate-700 transition-colors z-[1000]">
              Click on the map to tag location
            </div>
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">Photo or Video Proof (Optional)</label>
          
          {!imageBase64 ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-8 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/50 hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors cursor-pointer"
            >
              <UploadCloud className="h-8 w-8 mb-2 text-slate-400 dark:text-slate-500" />
              <p className="text-sm font-medium">Click to upload photo or short video</p>
              <p className="text-xs mt-1 text-slate-400 dark:text-slate-500">JPG, PNG, MP4 up to 5MB</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative inline-block">
                {imageBase64.startsWith('data:video') ? (
                   <video src={imageBase64} controls className="h-32 w-32 object-cover rounded-xl border border-slate-200 dark:border-slate-600" />
                ) : (
                   <img src={imageBase64} alt="Preview" className="h-32 w-32 object-cover rounded-xl border border-slate-200 dark:border-slate-600" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setImageBase64(null);
                    setImageAnalysis(null);
                  }}
                  className="absolute -top-2 -right-2 bg-white dark:bg-slate-700 rounded-full p-1 shadow-md border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              
              {!imageAnalysis ? (
                <div>
                  <button
                    type="button"
                    onClick={handleAnalyzeImage}
                    disabled={analyzingImage}
                    className="px-4 py-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400 font-semibold text-sm rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors flex items-center disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {analyzingImage ? (
                      <>
                        <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-indigo-700 dark:border-indigo-400 mr-2"></div>
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 mr-2" />
                        Analyze Image for Severity
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 transition-colors">
                  <div className="flex items-center text-slate-800 dark:text-slate-200 font-semibold mb-2">
                    <CheckCircle className="w-4 h-4 mr-2 text-green-500" />
                    AI Analysis Complete
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm mt-3">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-xs">Estimated Severity</span>
                      <span className={`font-bold ${
                        imageAnalysis.severity === 'CRITICAL' ? 'text-red-600 dark:text-red-400' :
                        imageAnalysis.severity === 'HIGH' ? 'text-orange-500 dark:text-orange-400' :
                        imageAnalysis.severity === 'MEDIUM' ? 'text-yellow-600 dark:text-yellow-400' :
                        'text-green-600 dark:text-green-400'
                      }`}>{imageAnalysis.severity}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-xs">Department</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{imageAnalysis.department}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImageChange} 
            accept="image/jpeg, image/png, image/webp, video/mp4, video/webm" 
            className="hidden" 
          />
        </div>

        <div className="pt-4 mt-8 border-t border-slate-100 dark:border-slate-700 flex justify-end transition-colors">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-6 py-3 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-sm rounded-xl mr-4 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-8 py-3 bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-sm transition-colors flex items-center disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Processing...
              </>
            ) : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
