const express = require('express');
const crypto = require('crypto');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { BookingStatus, SeatStatus, PaymentStatus, RefundStatus, FlightStatus } = require('@prisma/client');
const router = express.Router();
const makePnr = () => crypto.randomBytes(5).toString('hex').toUpperCase();
const validUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v||''));

router.post('/bookings', requireAuth, async (req,res,next)=>{
 try {
  const {flightId,cabinClass,passengers,contactEmail,contactPhone}=req.body||{};
  if(!validUuid(flightId)||!Array.isArray(passengers)||!passengers.length||passengers.length>9) return res.status(400).json({error:'A valid flightId and 1-9 passengers are required'});
  if(passengers.some(p=>!p.firstName?.trim()||!p.lastName?.trim()||!validUuid(p.seatId))) return res.status(400).json({error:'Each passenger needs firstName, lastName and a valid locked seatId'});
  if(new Set(passengers.map(p=>p.seatId)).size!==passengers.length) return res.status(400).json({error:'Duplicate seat selection'});
  const result=await prisma.$transaction(async tx=>{
   const flight=await tx.flight.findUnique({where:{id:flightId},include:{seats:true}});
   if(!flight||flight.status===FlightStatus.CANCELLED) throw Object.assign(new Error('Flight unavailable'),{status:404});
   const seats=await tx.seat.findMany({where:{id:{in:passengers.map(p=>p.seatId)},flightId,status:SeatStatus.LOCKED,lockedByUserId:req.user.id,lockedUntil:{gt:new Date()}}});
   if(seats.length!==passengers.length) throw Object.assign(new Error('One or more seats are not actively locked by you'),{status:409});
   if(seats.some(s=>s.cabinClass!==cabinClass)) throw Object.assign(new Error('Selected seats do not match cabin class'),{status:400});
   const amount=seats.reduce((sum,s)=>sum+Number(s.price||flight.baseFare),0)+Number(flight.taxes||0)*passengers.length;
   const booking=await tx.booking.create({data:{userId:req.user.id,flightId,pnr:makePnr(),status:BookingStatus.PENDING,cabinClass,totalFare:amount,contactEmail:contactEmail||req.user.email,contactPhone,passengers:{create:passengers.map(p=>({firstName:p.firstName.trim(),lastName:p.lastName.trim(),age:p.age?Number(p.age):null,gender:p.gender||null,seatId:p.seatId}))}},include:{passengers:true,flight:{include:{airline:true,route:{include:{originAirport:true,destinationAirport:true}}}}}});
   await tx.seat.updateMany({where:{id:{in:passengers.map(p=>p.seatId)},status:SeatStatus.LOCKED,lockedByUserId:req.user.id},data:{status:SeatStatus.BOOKED,lockedByUserId:null,lockedUntil:null,version:{increment:1}}});
   return booking;
  });
  res.status(201).json(result);
 }catch(e){if(e.status)return res.status(e.status).json({error:e.message});next(e)}
});
router.get('/bookings/my',requireAuth,async(req,res,next)=>{try{const rows=await prisma.booking.findMany({where:{userId:req.user.id},include:{flight:{include:{airline:true,route:{include:{originAirport:true,destinationAirport:true}}}},passengers:{include:{seat:true}},payments:{select:{status:true,amount:true}},refunds:true,disruptionOffers:true},orderBy:{bookedAt:'desc'}});res.json(rows)}catch(e){next(e)}});
router.get('/bookings/:pnr',requireAuth,async(req,res,next)=>{try{const b=await prisma.booking.findUnique({where:{pnr:req.params.pnr.toUpperCase()},include:{flight:{include:{airline:true,route:{include:{originAirport:true,destinationAirport:true}}}},passengers:{include:{seat:true,checkIn:true}},payments:true,refunds:true,disruptionOffers:true}});if(!b|| (b.userId!==req.user.id&&req.user.role!=='ADMIN'))return res.status(404).json({error:'Booking not found'});res.json(b)}catch(e){next(e)}});
router.post('/bookings/:pnr/cancel',requireAuth,async(req,res,next)=>{try{const b=await prisma.booking.findUnique({where:{pnr:req.params.pnr.toUpperCase()},include:{payments:true,passengers:true}});if(!b||(b.userId!==req.user.id&&req.user.role!=='ADMIN'))return res.status(404).json({error:'Booking not found'});if(b.status!=='CONFIRMED')return res.status(409).json({error:'Only confirmed bookings can be cancelled'});const paid=b.payments.find(p=>p.status==='CAPTURED');const refundAmount=paid?Number(paid.amount)*0.9:0;const out=await prisma.$transaction(async tx=>{await tx.booking.update({where:{id:b.id},data:{status:BookingStatus.CANCELLED}});const seatIds=b.passengers.map(p=>p.seatId).filter(Boolean);if(seatIds.length){await tx.passenger.updateMany({where:{bookingId:b.id},data:{seatId:null}});await tx.seat.updateMany({where:{id:{in:seatIds},status:SeatStatus.BOOKED},data:{status:SeatStatus.AVAILABLE,version:{increment:1}}});await tx.flight.update({where:{id:b.flightId},data:{availableSeats:{increment:seatIds.length}}})}let refund=null;if(paid&&refundAmount>0)refund=await tx.refund.create({data:{bookingId:b.id,paymentId:paid.id,amount:refundAmount,status:RefundStatus.INITIATED,reason:req.body?.reason||'Passenger cancellation'}});return {booking:await tx.booking.findUnique({where:{id:b.id}}),refund}});res.json(out)}catch(e){next(e)}});
module.exports=router;
